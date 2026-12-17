"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { MODELO_PDF_CONFIG_PADRAO, type ModeloPdfConfig } from "@/types/db";
import { resolverModeloPdf } from "@/lib/pdf/resolverModelo";
import { gerarEArmazenarPdf, gerarEArmazenarDocx } from "@/lib/pdf/gerar";

export interface ResultadoModelo {
  ok: boolean;
  erro?: string;
  modeloId?: string;
}

async function usuarioAtual() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sessão não encontrada. Entre novamente.");
  return user;
}

function montarConfig(formData: FormData): ModeloPdfConfig {
  const num = (chave: string, padrao: number) => {
    const v = formData.get(chave);
    const n = Number(v);
    return v && !Number.isNaN(n) ? n : padrao;
  };
  const texto = (chave: string, padrao: string) => String(formData.get(chave) ?? padrao).trim() || padrao;
  const bool = (chave: string) => String(formData.get(chave) ?? "false") === "true";

  return {
    corTitulo: texto("corTitulo", MODELO_PDF_CONFIG_PADRAO.corTitulo),
    corLegenda: texto("corLegenda", MODELO_PDF_CONFIG_PADRAO.corLegenda),
    corTexto: texto("corTexto", MODELO_PDF_CONFIG_PADRAO.corTexto),
    tamanhoFonteTitulo: num("tamanhoFonteTitulo", MODELO_PDF_CONFIG_PADRAO.tamanhoFonteTitulo),
    tamanhoFonteTexto: num("tamanhoFonteTexto", MODELO_PDF_CONFIG_PADRAO.tamanhoFonteTexto),
    tamanhoFonteLegenda: num("tamanhoFonteLegenda", MODELO_PDF_CONFIG_PADRAO.tamanhoFonteLegenda),
    fotosPorPagina: num("fotosPorPagina", MODELO_PDF_CONFIG_PADRAO.fotosPorPagina),
    margemMm: num("margemMm", MODELO_PDF_CONFIG_PADRAO.margemMm),
    espacamentoFotosMm: num("espacamentoFotosMm", MODELO_PDF_CONFIG_PADRAO.espacamentoFotosMm),
    bordaFoto: bool("bordaFoto"),
    corBordaFoto: texto("corBordaFoto", MODELO_PDF_CONFIG_PADRAO.corBordaFoto),
    capaSeparada: bool("capaSeparada"),
    mostrarLogoTodasPaginas: bool("mostrarLogoTodasPaginas"),
    mostrarPeriodo: bool("mostrarPeriodo"),
    rodape: String(formData.get("rodape") ?? ""),
    tituloPrincipal: texto("tituloPrincipal", MODELO_PDF_CONFIG_PADRAO.tituloPrincipal),
  };
}

export async function salvarModelo(formData: FormData): Promise<ResultadoModelo> {
  const supabase = await createClient();
  const user = await usuarioAtual();

  const id = String(formData.get("id") ?? "").trim() || null;
  const nome = String(formData.get("nome") ?? "").trim();
  const contrato_id = String(formData.get("contrato_id") ?? "").trim() || null;
  const tipo_servico_id = String(formData.get("tipo_servico_id") ?? "").trim() || null;

  if (!nome) return { ok: false, erro: "Dê um nome ao modelo." };
  if (tipo_servico_id && !contrato_id) {
    return { ok: false, erro: "Um modelo específico por tipo de serviço precisa estar ligado a um contrato." };
  }

  const config = montarConfig(formData);

  let modeloId = id;
  if (id) {
    const { error } = await supabase
      .from("modelos_pdf")
      .update({ nome, contrato_id, tipo_servico_id, config, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) {
      if (error.code === "23505") {
        return { ok: false, erro: "Já existe um modelo para essa combinação de contrato + tipo de serviço." };
      }
      return { ok: false, erro: error.message };
    }
  } else {
    const { data, error } = await supabase
      .from("modelos_pdf")
      .insert({ nome, contrato_id, tipo_servico_id, config, created_by: user.id })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505") {
        return { ok: false, erro: "Já existe um modelo para essa combinação de contrato + tipo de serviço." };
      }
      return { ok: false, erro: error.message };
    }
    modeloId = data.id;
  }

  const logo = formData.get("logo");
  if (logo instanceof File && logo.size > 0 && modeloId) {
    const extensao = logo.name.split(".").pop() ?? "png";
    const caminho = `modelos/${modeloId}.${extensao}`;
    const { error: erroUpload } = await supabase.storage
      .from("logos")
      .upload(caminho, logo, { contentType: logo.type, upsert: true });
    if (!erroUpload) {
      await supabase.from("modelos_pdf").update({ logo_path: caminho }).eq("id", modeloId);
    }
  }

  revalidatePath("/modelos-pdf");
  return { ok: true, modeloId: modeloId ?? undefined };
}

export async function excluirModelo(id: string): Promise<ResultadoModelo> {
  const supabase = await createClient();
  await usuarioAtual();

  const { data: modelo } = await supabase.from("modelos_pdf").select("logo_path").eq("id", id).maybeSingle();
  if (modelo?.logo_path) {
    await supabase.storage.from("logos").remove([modelo.logo_path]);
  }

  const { error } = await supabase.from("modelos_pdf").delete().eq("id", id);
  if (error) return { ok: false, erro: "Não foi possível excluir este modelo." };

  revalidatePath("/modelos-pdf");
  return { ok: true };
}

const LIMITE_REGENERACAO = 150;

/**
 * Regenera (em massa) os PDFs/Word de todos os relatórios cujo modelo aplicável (após resolver
 * a cadeia específico -> padrão do contrato -> padrão geral) é este. Processa de fato cada
 * documento (não apenas limpa cache), respeitando um limite por chamada para não estourar o tempo
 * de execução; se houver mais, informa para rodar de novo.
 */
export async function regenerarDocumentosDoModelo(
  modeloId: string
): Promise<{ ok: boolean; total: number; falhas: number; restantes?: number; erro?: string }> {
  const supabase = await createClient();
  await usuarioAtual();

  const { data: modelo } = await supabase
    .from("modelos_pdf")
    .select("contrato_id, tipo_servico_id")
    .eq("id", modeloId)
    .maybeSingle();
  if (!modelo) return { ok: false, total: 0, falhas: 0, erro: "Modelo não encontrado." };

  // conjunto candidato: se o modelo é específico de um contrato (e/ou tipo), restringe a consulta;
  // se é o padrão geral, todos os relatórios são candidatos (a verificação de resolução decide).
  let query = supabase.from("relatorios").select("id, contrato_id, tipo_servico_id");
  if (modelo.contrato_id) query = query.eq("contrato_id", modelo.contrato_id);
  if (modelo.tipo_servico_id) query = query.eq("tipo_servico_id", modelo.tipo_servico_id);

  const { data: candidatos, error } = await query;
  if (error) return { ok: false, total: 0, falhas: 0, erro: error.message };

  // confirma quais relatórios realmente resolvem para este modelo (pode haver um mais específico)
  const afetados: string[] = [];
  for (const r of candidatos ?? []) {
    const resolvido = await resolverModeloPdf(r.contrato_id, r.tipo_servico_id);
    if (resolvido.modeloId === modeloId) afetados.push(r.id);
  }

  const aProcessar = afetados.slice(0, LIMITE_REGENERACAO);
  let falhas = 0;
  for (const relatorioId of aProcessar) {
    const [resPdf, resDocx] = await Promise.all([gerarEArmazenarPdf(relatorioId), gerarEArmazenarDocx(relatorioId)]);
    if (!resPdf.ok || !resDocx.ok) falhas++;
  }

  revalidatePath("/relatorios");
  return {
    ok: true,
    total: aProcessar.length,
    falhas,
    restantes: afetados.length > LIMITE_REGENERACAO ? afetados.length - LIMITE_REGENERACAO : undefined,
  };
}
