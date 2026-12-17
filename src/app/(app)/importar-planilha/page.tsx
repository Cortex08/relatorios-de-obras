import { createClient } from "@/lib/supabase/server";
import { ImportarPlanilhaClient } from "./importar-planilha-client";
import type { Contrato, Nucleo, TipoServico } from "@/types/db";

export default async function ImportarPlanilhaPage() {
  const supabase = await createClient();

  const [contratosRes, nucleosRes, tiposRes] = await Promise.all([
    supabase.from("contratos").select("*").order("nome"),
    supabase.from("nucleos").select("*").order("nome"),
    supabase.from("tipos_servico").select("*").order("nome"),
  ]);

  return (
    <div className="p-6 md:p-8 max-w-5xl mx-auto">
      <h1 className="text-xl font-semibold text-brand-dark mb-1">Importar planilha (.xlsx)</h1>
      <p className="text-sm text-gray-500 mb-2">
        Cada linha da planilha vira um relatório. Fotos embutidas na planilha, posicionadas na mesma linha dos
        dados do imóvel, são associadas automaticamente a esse relatório.
      </p>
      <div className="text-xs text-gray-500 bg-gray-50 border border-border-subtle rounded-lg p-3 mb-6">
        A primeira linha deve conter os cabeçalhos. Colunas obrigatórias: <strong>Rua</strong> e{" "}
        <strong>Número</strong>. Opcionais: <strong>Complemento</strong>, <strong>Hidrômetros</strong> (separados
        por vírgula), <strong>Tipo de Serviço</strong> (substitui o padrão selecionado abaixo), <strong>Data
        Início</strong> e <strong>Data Fim</strong>.
      </div>

      <ImportarPlanilhaClient
        contratos={(contratosRes.data as Contrato[]) ?? []}
        nucleos={(nucleosRes.data as Nucleo[]) ?? []}
        tipos={(tiposRes.data as TipoServico[]) ?? []}
      />
    </div>
  );
}
