import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { FotosEditor } from "./fotos-editor";
import { DadosRelatorioEditor } from "./dados-editor";
import type { Contrato, Nucleo, Rua, TipoServico, Foto } from "@/types/db";

export default async function RelatorioDetalhePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: relatorio } = await supabase
    .from("relatorios")
    .select(
      "*, contrato:contratos(id,nome,codigo), nucleo:nucleos(id,nome), rua:ruas(id,nome), tipo_servico:tipos_servico(id,nome)"
    )
    .eq("id", id)
    .maybeSingle();

  if (!relatorio) notFound();

  const { data: fotos } = await supabase
    .from("fotos")
    .select("*")
    .eq("relatorio_id", id)
    .order("ordem");

  const fotosComUrl = await Promise.all(
    ((fotos as Foto[]) ?? []).map(async (f) => {
      const { data } = await supabase.storage.from("fotos").createSignedUrl(f.storage_path, 3600);
      return { ...f, url: data?.signedUrl ?? "" };
    })
  );

  const [contratosRes, tiposRes] = await Promise.all([
    supabase.from("contratos").select("*").order("nome"),
    supabase.from("tipos_servico").select("*").order("nome"),
  ]);

  const rel = relatorio as unknown as {
    id: string;
    numero: string;
    complemento: string | null;
    hidrometros: string[];
    data_inicio: string | null;
    data_fim: string | null;
    contrato: Pick<Contrato, "id" | "nome" | "codigo">;
    nucleo: Pick<Nucleo, "id" | "nome">;
    rua: Pick<Rua, "id" | "nome">;
    tipo_servico: Pick<TipoServico, "id" | "nome">;
  };

  return (
    <div className="p-6 md:p-8 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-brand-dark break-words">
          {rel.rua.nome}, Nº {rel.numero}
          {rel.complemento ? ` ${rel.complemento}` : ""}
        </h1>
        <p className="text-sm text-gray-500">
          {rel.contrato.nome} · {rel.nucleo.nome} · {rel.tipo_servico.nome}
        </p>
        <div className="flex gap-3 mt-3 text-sm">
          <a href={`/api/relatorios/${rel.id}/pdf`} className="botao-secundario">
            Baixar PDF
          </a>
          <a href={`/api/relatorios/${rel.id}/docx`} className="botao-secundario">
            Baixar Word
          </a>
        </div>
      </div>

      <DadosRelatorioEditor
        relatorio={rel}
        contratos={(contratosRes.data as Contrato[]) ?? []}
        tipos={(tiposRes.data as TipoServico[]) ?? []}
      />

      <FotosEditor relatorioId={rel.id} fotosIniciais={fotosComUrl} />
    </div>
  );
}
