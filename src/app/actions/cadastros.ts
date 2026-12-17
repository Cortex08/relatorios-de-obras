"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface ResultadoAcao {
  ok: boolean;
  erro?: string;
}

async function usuarioAtual() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sessão não encontrada. Entre novamente.");
  return user;
}

// ---------- CONTRATOS ----------
export async function criarContrato(formData: FormData): Promise<ResultadoAcao> {
  const supabase = await createClient();
  const user = await usuarioAtual();

  const nome = String(formData.get("nome") ?? "").trim();
  const codigo = String(formData.get("codigo") ?? "").trim();
  if (!nome || !codigo) return { ok: false, erro: "Nome e código são obrigatórios." };

  const { error } = await supabase.from("contratos").insert({
    nome,
    codigo,
    created_by: user.id,
  });

  if (error) {
    if (error.code === "23505") return { ok: false, erro: "Já existe um contrato com esse código." };
    return { ok: false, erro: error.message };
  }

  revalidatePath("/cadastros");
  return { ok: true };
}

export async function excluirContrato(id: string): Promise<ResultadoAcao> {
  const supabase = await createClient();

  const { count } = await supabase
    .from("nucleos")
    .select("*", { count: "exact", head: true })
    .eq("contrato_id", id);

  if (count && count > 0) {
    return {
      ok: false,
      erro: `Esse contrato tem ${count} núcleo(s) vinculado(s). Exclua ou mova os núcleos antes.`,
    };
  }

  const { error } = await supabase.from("contratos").delete().eq("id", id);
  if (error) return { ok: false, erro: error.message };

  revalidatePath("/cadastros");
  return { ok: true };
}

// ---------- NÚCLEOS ----------
export async function criarNucleo(formData: FormData): Promise<ResultadoAcao> {
  const supabase = await createClient();
  const user = await usuarioAtual();

  const contrato_id = String(formData.get("contrato_id") ?? "");
  const nome = String(formData.get("nome") ?? "").trim();
  const bairro = String(formData.get("bairro") ?? "").trim() || null;
  const cidade = String(formData.get("cidade") ?? "").trim() || null;

  if (!contrato_id || !nome) return { ok: false, erro: "Contrato e nome são obrigatórios." };

  const { error } = await supabase.from("nucleos").insert({
    contrato_id,
    nome,
    bairro,
    cidade,
    created_by: user.id,
  });

  if (error) {
    if (error.code === "23505") return { ok: false, erro: "Já existe um núcleo com esse nome nesse contrato." };
    return { ok: false, erro: error.message };
  }

  revalidatePath("/cadastros");
  return { ok: true };
}

export async function excluirNucleo(id: string): Promise<ResultadoAcao> {
  const supabase = await createClient();

  const { count } = await supabase
    .from("ruas")
    .select("*", { count: "exact", head: true })
    .eq("nucleo_id", id);

  if (count && count > 0) {
    return {
      ok: false,
      erro: `Esse núcleo tem ${count} rua(s) vinculada(s). Exclua ou mova as ruas antes.`,
    };
  }

  const { error } = await supabase.from("nucleos").delete().eq("id", id);
  if (error) return { ok: false, erro: error.message };

  revalidatePath("/cadastros");
  return { ok: true };
}

// ---------- RUAS ----------
export async function criarRua(formData: FormData): Promise<ResultadoAcao> {
  const supabase = await createClient();
  const user = await usuarioAtual();

  const nucleo_id = String(formData.get("nucleo_id") ?? "");
  const nome = String(formData.get("nome") ?? "").trim().toUpperCase();

  if (!nucleo_id || !nome) return { ok: false, erro: "Núcleo e nome da rua são obrigatórios." };

  const { error } = await supabase.from("ruas").insert({
    nucleo_id,
    nome,
    created_by: user.id,
  });

  if (error) {
    if (error.code === "23505") return { ok: false, erro: "Já existe essa rua nesse núcleo." };
    return { ok: false, erro: error.message };
  }

  revalidatePath("/cadastros");
  return { ok: true };
}

export async function excluirRua(id: string): Promise<ResultadoAcao> {
  const supabase = await createClient();

  const { count } = await supabase
    .from("relatorios")
    .select("*", { count: "exact", head: true })
    .eq("rua_id", id);

  if (count && count > 0) {
    return {
      ok: false,
      erro: `Essa rua tem ${count} relatório(s) vinculado(s). Não é possível excluir.`,
    };
  }

  const { error } = await supabase.from("ruas").delete().eq("id", id);
  if (error) return { ok: false, erro: error.message };

  revalidatePath("/cadastros");
  return { ok: true };
}

// ---------- TIPOS DE SERVIÇO ----------
export async function criarTipoServico(formData: FormData): Promise<ResultadoAcao> {
  const supabase = await createClient();
  const user = await usuarioAtual();

  const nome = String(formData.get("nome") ?? "").trim();
  if (!nome) return { ok: false, erro: "Nome é obrigatório." };

  const { error } = await supabase.from("tipos_servico").insert({
    nome,
    created_by: user.id,
  });

  if (error) {
    if (error.code === "23505") return { ok: false, erro: "Já existe um tipo de serviço com esse nome." };
    return { ok: false, erro: error.message };
  }

  revalidatePath("/cadastros");
  return { ok: true };
}

export async function excluirTipoServico(id: string): Promise<ResultadoAcao> {
  const supabase = await createClient();

  const { count } = await supabase
    .from("relatorios")
    .select("*", { count: "exact", head: true })
    .eq("tipo_servico_id", id);

  if (count && count > 0) {
    return {
      ok: false,
      erro: `Esse tipo de serviço tem ${count} relatório(s) vinculado(s). Não é possível excluir.`,
    };
  }

  const { error } = await supabase.from("tipos_servico").delete().eq("id", id);
  if (error) return { ok: false, erro: error.message };

  revalidatePath("/cadastros");
  return { ok: true };
}
