import { createClient } from "@/lib/supabase/server";
import { NovoRelatorioForm } from "./novo-relatorio-form";
import type { Contrato, Nucleo, Rua, TipoServico } from "@/types/db";

export default async function NovoRelatorioPage() {
  const supabase = await createClient();

  const [contratosRes, nucleosRes, ruasRes, tiposRes] = await Promise.all([
    supabase.from("contratos").select("*").order("nome"),
    supabase.from("nucleos").select("*").order("nome"),
    supabase.from("ruas").select("*").order("nome"),
    supabase.from("tipos_servico").select("*").order("nome"),
  ]);

  return (
    <div className="p-6 md:p-8 max-w-3xl mx-auto">
      <h1 className="text-xl font-semibold text-brand-dark mb-1">Novo relatório</h1>
      <p className="text-sm text-gray-500 mb-6">
        Cadastre o imóvel e envie ao menos uma foto. Você pode completar depois.
      </p>

      <NovoRelatorioForm
        contratos={(contratosRes.data as Contrato[]) ?? []}
        nucleos={(nucleosRes.data as Nucleo[]) ?? []}
        ruas={(ruasRes.data as Rua[]) ?? []}
        tipos={(tiposRes.data as TipoServico[]) ?? []}
      />
    </div>
  );
}
