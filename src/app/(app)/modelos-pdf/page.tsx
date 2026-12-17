import { createClient } from "@/lib/supabase/server";
import { ModelosPdfClient, type ModeloListado } from "./modelos-pdf-client";
import { MODELO_PDF_CONFIG_PADRAO, type ModeloPdfConfig } from "@/types/db";
import type { Contrato, TipoServico } from "@/types/db";

export default async function ModelosPdfPage() {
  const supabase = await createClient();

  const [modelosRes, contratosRes, tiposRes] = await Promise.all([
    supabase
      .from("modelos_pdf")
      .select("id, nome, contrato_id, tipo_servico_id, config, logo_path, contrato:contratos(nome), tipo_servico:tipos_servico(nome)")
      .order("created_at"),
    supabase.from("contratos").select("*").order("nome"),
    supabase.from("tipos_servico").select("*").order("nome"),
  ]);

  const modelosBrutos =
    (modelosRes.data as unknown as {
      id: string;
      nome: string;
      contrato_id: string | null;
      tipo_servico_id: string | null;
      config: Partial<ModeloPdfConfig>;
      logo_path: string | null;
      contrato: { nome: string } | null;
      tipo_servico: { nome: string } | null;
    }[]) ?? [];

  const modelos: ModeloListado[] = await Promise.all(
    modelosBrutos.map(async (m) => {
      let logoUrl: string | null = null;
      if (m.logo_path) {
        const { data } = await supabase.storage.from("logos").createSignedUrl(m.logo_path, 3600);
        logoUrl = data?.signedUrl ?? null;
      }
      return {
        id: m.id,
        nome: m.nome,
        contrato_id: m.contrato_id,
        tipo_servico_id: m.tipo_servico_id,
        config: { ...MODELO_PDF_CONFIG_PADRAO, ...m.config },
        logoUrl,
        contratoNome: m.contrato?.nome ?? null,
        tipoServicoNome: m.tipo_servico?.nome ?? null,
      };
    })
  );

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto">
      <h1 className="text-xl font-semibold text-brand-dark mb-1">Modelos de PDF</h1>
      <p className="text-sm text-gray-500 mb-6">
        Defina a aparência dos relatórios por contrato e/ou tipo de serviço. Um modelo específico tem prioridade
        sobre o padrão do contrato, que por sua vez tem prioridade sobre o padrão geral.
      </p>

      <ModelosPdfClient
        modelos={modelos}
        contratos={(contratosRes.data as Contrato[]) ?? []}
        tipos={(tiposRes.data as TipoServico[]) ?? []}
      />
    </div>
  );
}
