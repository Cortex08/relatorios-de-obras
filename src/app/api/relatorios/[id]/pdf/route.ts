import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { createClient } from "@/lib/supabase/server";
import { RelatorioDocumento, type FotoParaPdf } from "@/lib/pdf/RelatorioDocumento";
import { MODELO_PDF_CONFIG_PADRAO } from "@/types/db";

async function paraDataUri(supabase: Awaited<ReturnType<typeof createClient>>, path: string) {
  const { data, error } = await supabase.storage.from("fotos").download(path);
  if (error || !data) return null;
  const buffer = Buffer.from(await data.arrayBuffer());
  const extensao = path.split(".").pop()?.toLowerCase();
  const mime = extensao === "png" ? "image/png" : extensao === "webp" ? "image/webp" : "image/jpeg";
  return `data:${mime};base64,${buffer.toString("base64")}`;
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ erro: "Sessão expirada." }, { status: 401 });

  const { data: relatorio } = await supabase
    .from("relatorios")
    .select(
      "*, contrato:contratos(nome,logo_path), nucleo:nucleos(nome,cidade,bairro), rua:ruas(nome), tipo_servico:tipos_servico(nome)"
    )
    .eq("id", id)
    .maybeSingle();

  if (!relatorio) return NextResponse.json({ erro: "Relatório não encontrado." }, { status: 404 });

  const rel = relatorio as unknown as {
    numero: string;
    complemento: string | null;
    hidrometros: string[];
    data_inicio: string | null;
    data_fim: string | null;
    contrato: { nome: string; logo_path: string | null };
    nucleo: { nome: string; cidade: string | null; bairro: string | null };
    rua: { nome: string };
    tipo_servico: { nome: string };
  };

  const { data: fotos } = await supabase
    .from("fotos")
    .select("storage_path, descricao")
    .eq("relatorio_id", id)
    .order("ordem");

  const fotosParaPdf: FotoParaPdf[] = [];
  for (const f of fotos ?? []) {
    const dataUri = await paraDataUri(supabase, f.storage_path);
    if (dataUri) fotosParaPdf.push({ dataUri, legenda: f.descricao ?? "" });
  }

  let logoDataUri: string | null = null;
  if (rel.contrato.logo_path) {
    const { data } = await supabase.storage.from("logos").download(rel.contrato.logo_path);
    if (data) {
      const buffer = Buffer.from(await data.arrayBuffer());
      logoDataUri = `data:image/png;base64,${buffer.toString("base64")}`;
    }
  }

  const buffer = await renderToBuffer(
    RelatorioDocumento({
      dados: {
        rua: rel.rua.nome,
        numero: rel.numero,
        complemento: rel.complemento,
        nucleo: rel.nucleo.nome,
        cidade: rel.nucleo.cidade,
        bairro: rel.nucleo.bairro,
        tipoServico: rel.tipo_servico.nome,
        hidrometros: rel.hidrometros ?? [],
        dataInicio: rel.data_inicio,
        dataFim: rel.data_fim,
        logoDataUri,
        fotos: fotosParaPdf,
      },
      config: MODELO_PDF_CONFIG_PADRAO,
    })
  );

  const nomeArquivo = `${rel.rua.nome}-${rel.numero}${rel.complemento ? `-${rel.complemento}` : ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .toUpperCase();

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nomeArquivo}.pdf"`,
    },
  });
}
