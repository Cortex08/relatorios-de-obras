"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { calcularOrdemELegendas, type FotoParaOrdenar } from "@/lib/parsing/legendas";

const EXTENSOES_SUPORTADAS = /\.(jpe?g|png|webp)$/i;

export interface ResultadoItemLote {
  ok: boolean;
  status: "criado" | "duplicado" | "erro";
  erro?: string;
  relatorioId?: string;
  duplicadoDe?: { relatorioId: string; numero: string; complemento: string | null };
  fotosFalhas?: string[];
}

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

/** Encontra a rua pelo nome dentro do núcleo (case-insensitive); cria se não existir. */
async function resolverOuCriarRua(
  nucleoId: string,
  nomeRua: string,
  userId: string
): Promise<{ id: string } | { erro: string }> {
  const supabase = await createClient();
  const nomeNormalizado = nomeRua.trim().toUpperCase();
  if (!nomeNormalizado) return { erro: "Nome da rua vazio." };

  const { data: existente } = await supabase
    .from("ruas")
    .select("id")
    .eq("nucleo_id", nucleoId)
    .ilike("nome", nomeNormalizado)
    .maybeSingle();

  if (existente) return { id: existente.id };

  const { data: criada, error } = await supabase
    .from("ruas")
    .insert({ nucleo_id: nucleoId, nome: nomeNormalizado, created_by: userId })
    .select("id")
    .single();

  if (error) {
    // corrida: outra requisição do mesmo lote pode ter criado entre o select e o insert
    const { data: retry } = await supabase
      .from("ruas")
      .select("id")
      .eq("nucleo_id", nucleoId)
      .ilike("nome", nomeNormalizado)
      .maybeSingle();
    if (retry) return { id: retry.id };
    return { erro: `Não foi possível criar a rua "${nomeNormalizado}": ${error.message}` };
  }
  return { id: criada.id };
}

/**
 * Cria um relatório a partir de um item de lote (pasta ou linha de planilha) já parseado,
 * com upload das fotos. Nunca lança — item com erro retorna status "erro" para não
 * cancelar o restante do lote.
 */
export async function criarRelatorioLoteItem(formData: FormData): Promise<ResultadoItemLote> {
  try {
    const supabase = await createClient();
    const user = await usuarioAtual();

    const contrato_id = String(formData.get("contrato_id") ?? "");
    const nucleo_id = String(formData.get("nucleo_id") ?? "");
    const ruaNome = String(formData.get("rua_nome") ?? "").trim();
    const numero = String(formData.get("numero") ?? "").trim();
    const complemento = String(formData.get("complemento") ?? "").trim() || null;
    const tipo_servico_id = String(formData.get("tipo_servico_id") ?? "");
    const hidrometrosRaw = String(formData.get("hidrometros") ?? "").trim();
    const hidrometros = hidrometrosRaw
      ? hidrometrosRaw.split(",").map((h) => h.trim()).filter(Boolean)
      : [];
    const data_inicio = String(formData.get("data_inicio") ?? "") || null;
    const data_fim = String(formData.get("data_fim") ?? "") || null;
    const origem = (String(formData.get("origem") ?? "lote") as "lote" | "planilha");

    if (!contrato_id || !nucleo_id || !ruaNome || !numero || !tipo_servico_id) {
      return { ok: false, status: "erro", erro: "Dados incompletos (contrato, núcleo, rua, número ou tipo de serviço)." };
    }

    const rua = await resolverOuCriarRua(nucleo_id, ruaNome, user.id);
    if ("erro" in rua) return { ok: false, status: "erro", erro: rua.erro };

    const { data: relatorio, error: erroInsert } = await supabase
      .from("relatorios")
      .insert({
        contrato_id,
        nucleo_id,
        rua_id: rua.id,
        numero,
        complemento,
        tipo_servico_id,
        hidrometros,
        data_inicio,
        data_fim,
        created_by: user.id,
        origem,
      })
      .select("id")
      .single();

    if (erroInsert) {
      if (erroInsert.code === "23505") {
        const { data: existente } = await supabase
          .from("relatorios")
          .select("id, numero, complemento")
          .eq("contrato_id", contrato_id)
          .eq("rua_id", rua.id)
          .eq("numero", numero)
          .eq("complemento_normalizado", complemento ?? "")
          .maybeSingle();
        return {
          ok: false,
          status: "duplicado",
          erro: "Já existe um relatório para esse endereço nesse contrato.",
          duplicadoDe: existente
            ? { relatorioId: existente.id, numero: existente.numero, complemento: existente.complemento }
            : undefined,
        };
      }
      return { ok: false, status: "erro", erro: erroInsert.message };
    }

    const relatorioId = relatorio.id as string;

    const quantidade = Number(formData.get("quantidade_fotos") ?? 0);
    const arquivos: File[] = [];
    const naoSuportados: string[] = [];
    for (let i = 0; i < quantidade; i++) {
      const arquivo = formData.get(`foto_${i}`);
      if (!(arquivo instanceof File) || arquivo.size === 0) continue;
      if (!EXTENSOES_SUPORTADAS.test(arquivo.name)) {
        naoSuportados.push(arquivo.name);
        continue;
      }
      arquivos.push(arquivo);
    }

    if (arquivos.length === 0) {
      revalidatePath("/relatorios");
      return {
        ok: true,
        status: "criado",
        relatorioId,
        erro: naoSuportados.length > 0 ? `Formato não suportado: ${naoSuportados.join(", ")}.` : undefined,
      };
    }

    const paraOrdenar: FotoParaOrdenar[] = arquivos.map((f, i) => ({
      id: String(i),
      descricao: null,
      descricaoAutomatica: true,
      isHidrometro: false,
    }));
    const ordenadas = calcularOrdemELegendas(paraOrdenar);

    const falhas: string[] = [...naoSuportados];
    for (const o of ordenadas) {
      const f = arquivos[Number(o.id)];
      const extensao = f.name.split(".").pop();
      const caminho = `${relatorioId}/${o.ordem}-${slugify(f.name.replace(/\.[^.]+$/, ""))}.${extensao}`;

      const { error: erroUpload } = await supabase.storage
        .from("fotos")
        .upload(caminho, f, { contentType: f.type, upsert: true });

      if (erroUpload) {
        falhas.push(f.name);
        continue;
      }

      await supabase.from("fotos").insert({
        relatorio_id: relatorioId,
        storage_path: caminho,
        descricao: o.descricaoCalculada,
        descricao_automatica: true,
        ordem: o.ordem,
        is_hidrometro: false,
      });
    }

    revalidatePath("/relatorios");

    return {
      ok: true,
      status: "criado",
      relatorioId,
      fotosFalhas: falhas.length > 0 ? falhas : undefined,
      erro: falhas.length > 0 ? `${falhas.length} foto(s) falharam: ${falhas.join(", ")}.` : undefined,
    };
  } catch (e) {
    return { ok: false, status: "erro", erro: e instanceof Error ? e.message : "Erro desconhecido." };
  }
}
