import { NextResponse } from "next/server";
import { Document, Packer, Paragraph, TextRun, ImageRun, AlignmentType } from "docx";
import { createClient } from "@/lib/supabase/server";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ erro: "Sessão expirada." }, { status: 401 });

  const { data: relatorio } = await supabase
    .from("relatorios")
    .select("*, rua:ruas(nome), tipo_servico:tipos_servico(nome)")
    .eq("id", id)
    .maybeSingle();

  if (!relatorio) return NextResponse.json({ erro: "Relatório não encontrado." }, { status: 404 });

  const rel = relatorio as unknown as {
    numero: string;
    complemento: string | null;
    hidrometros: string[];
    data_inicio: string | null;
    data_fim: string | null;
    rua: { nome: string };
    tipo_servico: { nome: string };
  };

  const { data: fotos } = await supabase
    .from("fotos")
    .select("storage_path, descricao")
    .eq("relatorio_id", id)
    .order("ordem");

  const paragrafos: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: "RELATÓRIO FOTOGRÁFICO", bold: true, size: 28, color: "0A2463" })],
    }),
    new Paragraph({
      alignment: AlignmentType.LEFT,
      children: [
        new TextRun({
          text: `RELATÓRIO FOTOGRÁFICO – ${rel.rua.nome}, Nº ${rel.numero}${
            rel.complemento ? ` ${rel.complemento}` : ""
          }`,
        }),
      ],
      spacing: { before: 200 },
    }),
    new Paragraph({ children: [new TextRun({ text: `TIPO DE SERVIÇO: ${rel.tipo_servico.nome.toUpperCase()}` })] }),
    ...(rel.hidrometros ?? []).map(
      (h) => new Paragraph({ children: [new TextRun({ text: `HIDRÔMETRO INSTALADO Nº ${h}` })] })
    ),
    new Paragraph({ text: "" }),
  ];

  let numero = 1;
  for (const f of fotos ?? []) {
    const { data: blob } = await supabase.storage.from("fotos").download(f.storage_path);
    if (!blob) continue;
    const buffer = new Uint8Array(await blob.arrayBuffer());

    paragrafos.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new ImageRun({
            data: buffer,
            transformation: { width: 420, height: 300 },
            type: "jpg",
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: `FOTO ${numero}: ${f.descricao ?? ""}`, color: "0A2463" })],
        spacing: { after: 300 },
      })
    );
    numero++;
  }

  const doc = new Document({ sections: [{ children: paragrafos }] });
  const buffer = await Packer.toBuffer(doc);

  const nomeArquivo = `${rel.rua.nome}-${rel.numero}${rel.complemento ? `-${rel.complemento}` : ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .toUpperCase();

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${nomeArquivo}.docx"`,
    },
  });
}
