import { renderToBuffer } from "@react-pdf/renderer";
import { Document, Packer, Paragraph, TextRun, ImageRun, AlignmentType } from "docx";
import { createClient } from "@/lib/supabase/server";
import { RelatorioDocumento, type FotoParaPdf } from "@/lib/pdf/RelatorioDocumento";
import { resolverModeloPdf } from "@/lib/pdf/resolverModelo";

type SupabaseClient = Awaited<ReturnType<typeof createClient>>;

async function paraDataUri(supabase: SupabaseClient, bucket: string, path: string) {
  const { data, error } = await supabase.storage.from(bucket).download(path);
  if (error || !data) return null;
  const buffer = Buffer.from(await data.arrayBuffer());
  const extensao = path.split(".").pop()?.toLowerCase();
  const mime = extensao === "png" ? "image/png" : extensao === "webp" ? "image/webp" : "image/jpeg";
  return `data:${mime};base64,${buffer.toString("base64")}`;
}

interface RelatorioParaDocumento {
  numero: string;
  complemento: string | null;
  hidrometros: string[];
  data_inicio: string | null;
  data_fim: string | null;
  contrato: { id: string; nome: string; logo_path: string | null };
  nucleo: { nome: string; cidade: string | null; bairro: string | null };
  rua: { nome: string };
  tipo_servico: { id: string; nome: string };
}

async function buscarRelatorio(supabase: SupabaseClient, relatorioId: string): Promise<RelatorioParaDocumento | null> {
  const { data } = await supabase
    .from("relatorios")
    .select(
      "*, contrato:contratos(id,nome,logo_path), nucleo:nucleos(nome,cidade,bairro), rua:ruas(nome), tipo_servico:tipos_servico(id,nome)"
    )
    .eq("id", relatorioId)
    .maybeSingle();
  return (data as unknown as RelatorioParaDocumento) ?? null;
}

export function nomeArquivoRelatorio(rel: { rua: { nome: string }; numero: string; complemento: string | null }) {
  return `${rel.rua.nome}-${rel.numero}${rel.complemento ? `-${rel.complemento}` : ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .toUpperCase();
}

/** Gera o PDF de um relatório, salva no storage (cache) e retorna o buffer + nome de arquivo. */
export async function gerarEArmazenarPdf(
  relatorioId: string
): Promise<{ ok: true; buffer: Buffer; nomeArquivo: string } | { ok: false; erro: string }> {
  const supabase = await createClient();
  const rel = await buscarRelatorio(supabase, relatorioId);
  if (!rel) return { ok: false, erro: "Relatório não encontrado." };

  const { data: fotos } = await supabase
    .from("fotos")
    .select("storage_path, descricao")
    .eq("relatorio_id", relatorioId)
    .order("ordem");

  const fotosParaPdf: FotoParaPdf[] = [];
  for (const f of fotos ?? []) {
    const dataUri = await paraDataUri(supabase, "fotos", f.storage_path);
    if (dataUri) fotosParaPdf.push({ dataUri, legenda: f.descricao ?? "" });
  }

  const modeloResolvido = await resolverModeloPdf(rel.contrato.id, rel.tipo_servico.id);
  const caminhoLogo = modeloResolvido.logoPath ?? rel.contrato.logo_path;
  const logoDataUri = caminhoLogo ? await paraDataUri(supabase, "logos", caminhoLogo) : null;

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
      config: modeloResolvido.config,
    })
  );

  const caminhoDocumento = `${relatorioId}/relatorio.pdf`;
  const { error: erroUpload } = await supabase.storage
    .from("documentos")
    .upload(caminhoDocumento, buffer, { contentType: "application/pdf", upsert: true });
  if (!erroUpload) {
    await supabase.from("documentos_gerados").upsert(
      {
        relatorio_id: relatorioId,
        tipo: "pdf",
        storage_path: caminhoDocumento,
        modelo_pdf_id: modeloResolvido.modeloId,
        gerado_em: new Date().toISOString(),
      },
      { onConflict: "relatorio_id,tipo" }
    );
  }

  return { ok: true, buffer, nomeArquivo: nomeArquivoRelatorio(rel) };
}

/** Gera o Word (.docx) de um relatório, salva no storage (cache) e retorna o buffer + nome de arquivo. */
export async function gerarEArmazenarDocx(
  relatorioId: string
): Promise<{ ok: true; buffer: Buffer; nomeArquivo: string } | { ok: false; erro: string }> {
  const supabase = await createClient();
  const rel = await buscarRelatorio(supabase, relatorioId);
  if (!rel) return { ok: false, erro: "Relatório não encontrado." };

  const { data: fotos } = await supabase
    .from("fotos")
    .select("storage_path, descricao")
    .eq("relatorio_id", relatorioId)
    .order("ordem");

  const modeloResolvido = await resolverModeloPdf(rel.contrato.id, rel.tipo_servico.id);
  const config = modeloResolvido.config;
  const corTitulo = config.corTitulo.replace("#", "");
  const corLegenda = config.corLegenda.replace("#", "");

  const paragrafos: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: config.tituloPrincipal, bold: true, size: 28, color: corTitulo })],
    }),
    new Paragraph({
      alignment: AlignmentType.LEFT,
      children: [
        new TextRun({
          text: `RELATÓRIO FOTOGRÁFICO – ${rel.rua.nome}, Nº ${rel.numero}${rel.complemento ? ` ${rel.complemento}` : ""}`,
        }),
      ],
      spacing: { before: 200 },
    }),
    new Paragraph({ children: [new TextRun({ text: `TIPO DE SERVIÇO: ${rel.tipo_servico.nome.toUpperCase()}` })] }),
    ...(rel.hidrometros ?? []).map(
      (h) => new Paragraph({ children: [new TextRun({ text: `HIDRÔMETRO INSTALADO Nº ${h}` })] })
    ),
    ...(config.mostrarPeriodo && (rel.data_inicio || rel.data_fim)
      ? [
          new Paragraph({
            children: [
              new TextRun({ text: `PERÍODO: ${rel.data_inicio ?? "—"} ${rel.data_fim ? `A ${rel.data_fim}` : ""}` }),
            ],
          }),
        ]
      : []),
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
        children: [new ImageRun({ data: buffer, transformation: { width: 420, height: 300 }, type: "jpg" })],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: `FOTO ${numero}: ${f.descricao ?? ""}`, color: corLegenda })],
        spacing: { after: 300 },
      })
    );
    numero++;
  }

  if (config.rodape) {
    paragrafos.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: config.rodape, size: 16, color: "9CA3AF" })],
      })
    );
  }

  const doc = new Document({ sections: [{ children: paragrafos }] });
  const buffer = Buffer.from(await Packer.toBuffer(doc));

  const caminhoDocumento = `${relatorioId}/relatorio.docx`;
  const { error: erroUpload } = await supabase.storage.from("documentos").upload(caminhoDocumento, buffer, {
    contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    upsert: true,
  });
  if (!erroUpload) {
    await supabase.from("documentos_gerados").upsert(
      {
        relatorio_id: relatorioId,
        tipo: "docx",
        storage_path: caminhoDocumento,
        modelo_pdf_id: modeloResolvido.modeloId,
        gerado_em: new Date().toISOString(),
      },
      { onConflict: "relatorio_id,tipo" }
    );
  }

  return { ok: true, buffer, nomeArquivo: nomeArquivoRelatorio(rel) };
}
