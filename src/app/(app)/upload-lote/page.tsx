import { createClient } from "@/lib/supabase/server";
import { UploadLoteClient } from "./upload-lote-client";
import type { Contrato, Nucleo, TipoServico } from "@/types/db";

export default async function UploadLotePage() {
  const supabase = await createClient();

  const [contratosRes, nucleosRes, tiposRes] = await Promise.all([
    supabase.from("contratos").select("*").order("nome"),
    supabase.from("nucleos").select("*").order("nome"),
    supabase.from("tipos_servico").select("*").order("nome"),
  ]);

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto">
      <h1 className="text-xl font-semibold text-brand-dark mb-1">Upload em lote por pastas</h1>
      <p className="text-sm text-gray-500 mb-6">
        Selecione uma pasta-mãe cujas subpastas sejam nomeadas com o endereço (ex: &quot;RUA TESTE 11 A
        Y25LM0313920&quot;). Cada subpasta vira um relatório, com as fotos dentro dela.
      </p>

      <UploadLoteClient
        contratos={(contratosRes.data as Contrato[]) ?? []}
        nucleos={(nucleosRes.data as Nucleo[]) ?? []}
        tipos={(tiposRes.data as TipoServico[]) ?? []}
      />
    </div>
  );
}
