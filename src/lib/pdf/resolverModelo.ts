import { createClient } from "@/lib/supabase/server";
import { MODELO_PDF_CONFIG_PADRAO, type ModeloPdfConfig } from "@/types/db";

export interface ModeloResolvido {
  modeloId: string | null;
  config: ModeloPdfConfig;
  logoPath: string | null;
}

/**
 * Resolve o modelo de PDF aplicável, com fallback em ordem:
 * específico (contrato+tipo_servico) -> padrão do contrato -> padrão geral -> config embutida.
 */
export async function resolverModeloPdf(contratoId: string, tipoServicoId: string): Promise<ModeloResolvido> {
  const supabase = await createClient();
  const { data: modelos } = await supabase
    .from("modelos_pdf")
    .select("id, contrato_id, tipo_servico_id, config, logo_path")
    .or(
      `and(contrato_id.eq.${contratoId},tipo_servico_id.eq.${tipoServicoId}),and(contrato_id.eq.${contratoId},tipo_servico_id.is.null),and(contrato_id.is.null,tipo_servico_id.is.null)`
    );

  const especifico = modelos?.find((m) => m.contrato_id === contratoId && m.tipo_servico_id === tipoServicoId);
  const padraoContrato = modelos?.find((m) => m.contrato_id === contratoId && m.tipo_servico_id === null);
  const padraoGeral = modelos?.find((m) => m.contrato_id === null && m.tipo_servico_id === null);

  const encontrado = especifico ?? padraoContrato ?? padraoGeral;
  if (!encontrado) return { modeloId: null, config: MODELO_PDF_CONFIG_PADRAO, logoPath: null };

  return {
    modeloId: encontrado.id,
    config: { ...MODELO_PDF_CONFIG_PADRAO, ...((encontrado.config as Partial<ModeloPdfConfig>) ?? {}) },
    logoPath: encontrado.logo_path,
  };
}
