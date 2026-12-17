import { createClient } from "@/lib/supabase/server";
import { CadastrosClient } from "./cadastros-client";
import type { Contrato, Nucleo, Rua, TipoServico } from "@/types/db";

export default async function CadastrosPage() {
  const supabase = await createClient();

  const [contratosRes, nucleosRes, ruasRes, tiposRes] = await Promise.all([
    supabase.from("contratos").select("*").order("nome"),
    supabase.from("nucleos").select("*").order("nome"),
    supabase.from("ruas").select("*").order("nome"),
    supabase.from("tipos_servico").select("*").order("nome"),
  ]);

  return (
    <div className="p-6 md:p-8 max-w-4xl mx-auto">
      <h1 className="text-xl font-semibold text-brand-dark mb-1">Cadastros</h1>
      <p className="text-sm text-gray-500 mb-6">
        Contratos, núcleos, ruas e tipos de serviço usados nos relatórios.
      </p>

      <CadastrosClient
        contratosIniciais={(contratosRes.data as Contrato[]) ?? []}
        nucleosIniciais={(nucleosRes.data as Nucleo[]) ?? []}
        ruasIniciais={(ruasRes.data as Rua[]) ?? []}
        tiposIniciais={(tiposRes.data as TipoServico[]) ?? []}
      />
    </div>
  );
}
