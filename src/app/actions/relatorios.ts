"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { calcularOrdemELegendas, type FotoParaOrdenar } from "@/lib/parsing/legendas";

export interface FotoEnviada {
  arquivo: File;
  descricao: string;
  descricaoManual: boolean;
  isHidrometro: boolean;
}

export interface ResultadoRelatorio {
  ok: boolean;
  erro?: string;
  duplicado?: {
    relatorioId: string;
    numero: string;
    complemento: string | null;
  };
  relatorioId?: string;
}

const EXTENSOES_SUPORTADAS = /\.(jpe?g|png|webp)$/i;

async function usuarioAtual() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sessão não encontrada. Entre novamente.");
  return user;
}

function slugify(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

export async function criarRelatorioComFotos(formData: FormData): Promise<ResultadoRelatorio> {
  const supabase = await createClient();
  const user = await usuarioAtual();

  const contrato_id = String(formData.get("contrato_id") ?? "");
  const nucleo_id = String(formData.get("nucleo_id") ?? "");
  const rua_id = String(formData.get("rua_id") ?? "");
  const numero = String(formData.get("numero") ?? "").trim();
  const complemento = String(formData.get("complemento") ?? "").trim() || null;
  const tipo_servico_id = String(formData.get("tipo_servico_id") ?? "");
  const hidrometrosRaw = String(formData.get("hidrometros") ?? "").trim();
  const hidrometros = hidrometrosRaw
    ? hidrometrosRaw.split(",").map((h) => h.trim()).filter(Boolean)
    : [];
  const data_inicio = String(formData.get("data_inicio") ?? "") || null;
  const data_fim = String(formData.get("data_fim") ?? "") || null;

  if (!contrato_id || !nucleo_id || !rua_id || !numero || !tipo_servico_id) {
    return { ok: false, erro: "Preencha contrato, núcleo, rua, número e tipo de serviço." };
  }

  if (data_inicio && data_fim && data_fim < data_inicio) {
    return { ok: false, erro: "A data de término não pode ser anterior à data de início." };
  }

  // monta lista de fotos a partir dos campos indexados foto_0, descricao_0, hidrometro_0, manual_0 ...
  const quantidade = Number(formData.get("quantidade_fotos") ?? 0);
  const fotos: { arquivo: File; descricao: string; manual: boolean; isHidrometro: boolean }[] = [];
  const naoSuportados: string[] = [];

  for (let i = 0; i < quantidade; i++) {
    const arquivo = formData.get(`foto_${i}`);
    if (!(arquivo instanceof File) || arquivo.size === 0) continue;

    if (!EXTENSOES_SUPORTADAS.test(arquivo.name)) {
      naoSuportados.push(arquivo.name);
      continue;
    }

    fotos.push({
      arquivo,
      descricao: String(formData.get(`descricao_${i}`) ?? ""),
      manual: String(formData.get(`manual_${i}`) ?? "false") === "true",
      isHidrometro: String(formData.get(`hidrometro_${i}`) ?? "false") === "true",
    });
  }

  if (naoSuportados.length > 0) {
    return {
      ok: false,
      erro: `Formato não suportado em: ${naoSuportados.join(", ")}. Use JPG, JPEG, PNG ou WEBP.`,
    };
  }

  // 1) cria o relatório
  const { data: relatorio, error: erroInsert } = await supabase
    .from("relatorios")
    .insert({
      contrato_id,
      nucleo_id,
      rua_id,
      numero,
      complemento,
      tipo_servico_id,
      hidrometros,
      data_inicio,
      data_fim,
      created_by: user.id,
      origem: "manual",
    })
    .select("id")
    .single();

  if (erroInsert) {
    if (erroInsert.code === "23505") {
      const { data: existente } = await supabase
        .from("relatorios")
        .select("id, numero, complemento")
        .eq("contrato_id", contrato_id)
        .eq("rua_id", rua_id)
        .eq("numero", numero)
        .eq("complemento_normalizado", complemento ?? "")
        .maybeSingle();

      return {
        ok: false,
        duplicado: existente
          ? { relatorioId: existente.id, numero: existente.numero, complemento: existente.complemento }
          : undefined,
        erro: "Já existe um relatório para esse endereço nesse contrato.",
      };
    }
    return { ok: false, erro: erroInsert.message };
  }

  const relatorioId = relatorio.id as string;

  if (fotos.length === 0) {
    revalidatePath("/relatorios");
    return { ok: true, relatorioId };
  }

  // 2) calcula ordem e legendas finais
  const paraOrdenar: FotoParaOrdenar[] = fotos.map((f, i) => ({
    id: String(i),
    descricao: f.manual ? f.descricao : null,
    descricaoAutomatica: !f.manual,
    isHidrometro: f.isHidrometro,
  }));
  const ordenadas = calcularOrdemELegendas(paraOrdenar);

  // 3) upload de cada arquivo + insert na tabela fotos
  const falhas: string[] = [];
  for (const o of ordenadas) {
    const f = fotos[Number(o.id)];
    const extensao = f.arquivo.name.split(".").pop();
    const caminho = `${relatorioId}/${o.ordem}-${slugify(f.arquivo.name.replace(/\.[^.]+$/, ""))}.${extensao}`;

    const { error: erroUpload } = await supabase.storage
      .from("fotos")
      .upload(caminho, f.arquivo, { contentType: f.arquivo.type, upsert: true });

    if (erroUpload) {
      falhas.push(f.arquivo.name);
      continue;
    }

    await supabase.from("fotos").insert({
      relatorio_id: relatorioId,
      storage_path: caminho,
      descricao: o.descricaoCalculada,
      descricao_automatica: !f.manual,
      ordem: o.ordem,
      is_hidrometro: f.isHidrometro,
    });
  }

  revalidatePath("/relatorios");

  if (falhas.length > 0) {
    return {
      ok: true,
      relatorioId,
      erro: `Relatório salvo, mas ${falhas.length} foto(s) falharam no envio: ${falhas.join(", ")}. Tente adicioná-las novamente pela listagem.`,
    };
  }

  return { ok: true, relatorioId };
}

/** Adiciona fotos a um relatório já existente, recalculando apenas as legendas automáticas. */
export async function adicionarFotos(
  relatorioId: string,
  formData: FormData
): Promise<ResultadoRelatorio> {
  const supabase = await createClient();
  await usuarioAtual();

  const { data: existentes, error: erroExistentes } = await supabase
    .from("fotos")
    .select("id, descricao, descricao_automatica, ordem, is_hidrometro, storage_path")
    .eq("relatorio_id", relatorioId)
    .order("ordem");

  if (erroExistentes) return { ok: false, erro: erroExistentes.message };

  const quantidade = Number(formData.get("quantidade_fotos") ?? 0);
  const novas: { arquivo: File; descricao: string; manual: boolean; isHidrometro: boolean }[] = [];
  const naoSuportados: string[] = [];

  for (let i = 0; i < quantidade; i++) {
    const arquivo = formData.get(`foto_${i}`);
    if (!(arquivo instanceof File) || arquivo.size === 0) continue;
    if (!EXTENSOES_SUPORTADAS.test(arquivo.name)) {
      naoSuportados.push(arquivo.name);
      continue;
    }
    novas.push({
      arquivo,
      descricao: String(formData.get(`descricao_${i}`) ?? ""),
      manual: String(formData.get(`manual_${i}`) ?? "false") === "true",
      isHidrometro: String(formData.get(`hidrometro_${i}`) ?? "false") === "true",
    });
  }

  if (naoSuportados.length > 0) {
    return {
      ok: false,
      erro: `Formato não suportado em: ${naoSuportados.join(", ")}. Use JPG, JPEG, PNG ou WEBP.`,
    };
  }

  const paraOrdenar: FotoParaOrdenar[] = [
    ...(existentes ?? []).map((e) => ({
      id: `existente-${e.id}`,
      descricao: e.descricao,
      descricaoAutomatica: e.descricao_automatica,
      isHidrometro: e.is_hidrometro,
    })),
    ...novas.map((f, i) => ({
      id: `nova-${i}`,
      descricao: f.manual ? f.descricao : null,
      descricaoAutomatica: !f.manual,
      isHidrometro: f.isHidrometro,
    })),
  ];
  const ordenadas = calcularOrdemELegendas(paraOrdenar);

  const falhas: string[] = [];
  for (const o of ordenadas) {
    if (o.id.startsWith("existente-")) {
      const idOriginal = o.id.replace("existente-", "");
      // só atualiza ordem/descrição se a legenda automática mudou
      await supabase
        .from("fotos")
        .update({ ordem: o.ordem, descricao: o.descricaoCalculada })
        .eq("id", idOriginal);
      continue;
    }

    const i = Number(o.id.replace("nova-", ""));
    const f = novas[i];
    const extensao = f.arquivo.name.split(".").pop();
    const caminho = `${relatorioId}/${o.ordem}-${slugify(f.arquivo.name.replace(/\.[^.]+$/, ""))}.${extensao}`;

    const { error: erroUpload } = await supabase.storage
      .from("fotos")
      .upload(caminho, f.arquivo, { contentType: f.arquivo.type, upsert: true });

    if (erroUpload) {
      falhas.push(f.arquivo.name);
      continue;
    }

    await supabase.from("fotos").insert({
      relatorio_id: relatorioId,
      storage_path: caminho,
      descricao: o.descricaoCalculada,
      descricao_automatica: !f.manual,
      ordem: o.ordem,
      is_hidrometro: f.isHidrometro,
    });
  }

  revalidatePath("/relatorios");
  revalidatePath(`/relatorios/${relatorioId}`);

  if (falhas.length > 0) {
    return {
      ok: true,
      relatorioId,
      erro: `${falhas.length} foto(s) falharam no envio: ${falhas.join(", ")}. Tente novamente.`,
    };
  }
  return { ok: true, relatorioId };
}

async function recalcularEAplicar(
  relatorioId: string,
  fotosEmOrdem: { id: string; descricao: string | null; descricao_automatica: boolean; is_hidrometro: boolean }[]
) {
  const supabase = await createClient();
  const paraOrdenar: FotoParaOrdenar[] = fotosEmOrdem.map((f) => ({
    id: f.id,
    descricao: f.descricao,
    descricaoAutomatica: f.descricao_automatica,
    isHidrometro: f.is_hidrometro,
  }));
  const ordenadas = calcularOrdemELegendas(paraOrdenar);
  await Promise.all(
    ordenadas.map((o) =>
      supabase.from("fotos").update({ ordem: o.ordem, descricao: o.descricaoCalculada }).eq("id", o.id)
    )
  );
  revalidatePath(`/relatorios/${relatorioId}`);
  revalidatePath("/relatorios");
}

export async function excluirFoto(relatorioId: string, fotoId: string): Promise<ResultadoRelatorio> {
  const supabase = await createClient();
  await usuarioAtual();

  const { data: foto } = await supabase.from("fotos").select("storage_path").eq("id", fotoId).single();
  if (foto) {
    await supabase.storage.from("fotos").remove([foto.storage_path]);
  }
  const { error } = await supabase.from("fotos").delete().eq("id", fotoId);
  if (error) return { ok: false, erro: error.message };

  const { data: restantes } = await supabase
    .from("fotos")
    .select("id, descricao, descricao_automatica, is_hidrometro")
    .eq("relatorio_id", relatorioId)
    .order("ordem");

  await recalcularEAplicar(relatorioId, restantes ?? []);
  return { ok: true, relatorioId };
}

export async function atualizarDescricaoFoto(
  relatorioId: string,
  fotoId: string,
  descricao: string
): Promise<ResultadoRelatorio> {
  const supabase = await createClient();
  await usuarioAtual();
  const { error } = await supabase
    .from("fotos")
    .update({ descricao, descricao_automatica: false })
    .eq("id", fotoId);
  if (error) return { ok: false, erro: error.message };
  revalidatePath(`/relatorios/${relatorioId}`);
  return { ok: true, relatorioId };
}

export async function alternarHidrometroFoto(
  relatorioId: string,
  fotoId: string,
  isHidrometro: boolean
): Promise<ResultadoRelatorio> {
  const supabase = await createClient();
  await usuarioAtual();

  await supabase.from("fotos").update({ is_hidrometro: isHidrometro }).eq("id", fotoId);

  const { data: todas } = await supabase
    .from("fotos")
    .select("id, descricao, descricao_automatica, is_hidrometro")
    .eq("relatorio_id", relatorioId)
    .order("ordem");

  await recalcularEAplicar(relatorioId, todas ?? []);
  return { ok: true, relatorioId };
}

export async function moverFoto(
  relatorioId: string,
  fotoId: string,
  direcao: "cima" | "baixo"
): Promise<ResultadoRelatorio> {
  const supabase = await createClient();
  await usuarioAtual();

  const { data: todas } = await supabase
    .from("fotos")
    .select("id, descricao, descricao_automatica, is_hidrometro")
    .eq("relatorio_id", relatorioId)
    .order("ordem");

  if (!todas) return { ok: false, erro: "Relatório sem fotos." };

  const idx = todas.findIndex((f) => f.id === fotoId);
  const destino = direcao === "cima" ? idx - 1 : idx + 1;
  if (idx === -1 || destino < 0 || destino >= todas.length) return { ok: true, relatorioId };
  // só troca entre fotos do mesmo grupo (comuns entre si, hidrômetro entre si)
  if (todas[idx].is_hidrometro !== todas[destino].is_hidrometro) return { ok: true, relatorioId };

  const copia = [...todas];
  [copia[idx], copia[destino]] = [copia[destino], copia[idx]];

  await recalcularEAplicar(relatorioId, copia);
  return { ok: true, relatorioId };
}

export async function atualizarDadosRelatorio(
  relatorioId: string,
  formData: FormData
): Promise<ResultadoRelatorio> {
  const supabase = await createClient();
  await usuarioAtual();

  const numero = String(formData.get("numero") ?? "").trim();
  const complemento = String(formData.get("complemento") ?? "").trim() || null;
  const tipo_servico_id = String(formData.get("tipo_servico_id") ?? "");
  const hidrometrosRaw = String(formData.get("hidrometros") ?? "").trim();
  const hidrometros = hidrometrosRaw ? hidrometrosRaw.split(",").map((h) => h.trim()).filter(Boolean) : [];
  const data_inicio = String(formData.get("data_inicio") ?? "") || null;
  const data_fim = String(formData.get("data_fim") ?? "") || null;

  if (data_inicio && data_fim && data_fim < data_inicio) {
    return { ok: false, erro: "A data de término não pode ser anterior à data de início." };
  }

  const { error } = await supabase
    .from("relatorios")
    .update({ numero, complemento, tipo_servico_id, hidrometros, data_inicio, data_fim })
    .eq("id", relatorioId);

  if (error) {
    if (error.code === "23505") return { ok: false, erro: "Já existe outro relatório com esse endereço nesse contrato." };
    return { ok: false, erro: error.message };
  }

  revalidatePath(`/relatorios/${relatorioId}`);
  revalidatePath("/relatorios");
  return { ok: true, relatorioId };
}

export async function excluirRelatorio(relatorioId: string): Promise<ResultadoRelatorio> {
  const supabase = await createClient();
  await usuarioAtual();

  const { data: fotos } = await supabase.from("fotos").select("storage_path").eq("relatorio_id", relatorioId);
  if (fotos && fotos.length > 0) {
    await supabase.storage.from("fotos").remove(fotos.map((f) => f.storage_path));
  }
  const { data: documentos } = await supabase
    .from("documentos_gerados")
    .select("storage_path")
    .eq("relatorio_id", relatorioId);
  if (documentos && documentos.length > 0) {
    await supabase.storage.from("documentos").remove(documentos.map((d) => d.storage_path));
  }

  const { error } = await supabase.from("relatorios").delete().eq("id", relatorioId);
  if (error) return { ok: false, erro: "Você não tem permissão para excluir este relatório, ou ele não existe mais." };

  revalidatePath("/relatorios");
  return { ok: true };
}

export interface ResultadoExclusaoLote {
  total: number;
  excluidos: number;
  falhas: { relatorioId: string; erro: string }[];
}

/** Exclui vários relatórios; um erro em um item nunca cancela os demais. */
export async function excluirRelatoriosLote(relatorioIds: string[]): Promise<ResultadoExclusaoLote> {
  const falhas: { relatorioId: string; erro: string }[] = [];
  let excluidos = 0;

  for (const id of relatorioIds) {
    const resultado = await excluirRelatorio(id);
    if (resultado.ok) excluidos++;
    else falhas.push({ relatorioId: id, erro: resultado.erro ?? "Erro desconhecido." });
  }

  return { total: relatorioIds.length, excluidos, falhas };
}
