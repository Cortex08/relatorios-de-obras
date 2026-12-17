import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { QuickAddFotos } from "./quick-add-fotos";
import type { Contrato, Nucleo, Rua } from "@/types/db";

const POR_PAGINA = 20;

export default async function RelatoriosPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const pagina = Math.max(1, Number(sp.pagina ?? 1));
  const contratoFiltro = typeof sp.contrato === "string" ? sp.contrato : "";
  const nucleoFiltro = typeof sp.nucleo === "string" ? sp.nucleo : "";
  const ruaFiltro = typeof sp.rua === "string" ? sp.rua : "";
  const busca = typeof sp.busca === "string" ? sp.busca.trim() : "";

  const supabase = await createClient();

  const [contratosRes, nucleosRes, ruasRes] = await Promise.all([
    supabase.from("contratos").select("*").order("nome"),
    supabase.from("nucleos").select("*").order("nome"),
    supabase.from("ruas").select("*").order("nome"),
  ]);
  const contratos = (contratosRes.data as Contrato[]) ?? [];
  const nucleos = (nucleosRes.data as Nucleo[]) ?? [];
  const ruas = (ruasRes.data as Rua[]) ?? [];

  let query = supabase
    .from("relatorios")
    .select(
      "id, numero, complemento, hidrometros, data_inicio, data_fim, created_at, contrato:contratos(id,nome), nucleo:nucleos(id,nome), rua:ruas(id,nome), tipo_servico:tipos_servico(id,nome), fotos(count)",
      { count: "exact" }
    )
    .order("created_at", { ascending: false });

  if (contratoFiltro) query = query.eq("contrato_id", contratoFiltro);
  if (nucleoFiltro) query = query.eq("nucleo_id", nucleoFiltro);
  if (ruaFiltro) query = query.eq("rua_id", ruaFiltro);
  if (busca) {
    query = query.or(
      `numero.ilike.%${busca}%,complemento.ilike.%${busca}%`
    );
  }

  const de = (pagina - 1) * POR_PAGINA;
  const ate = de + POR_PAGINA - 1;
  const { data, count, error } = await query.range(de, ate);

  const totalPaginas = count ? Math.ceil(count / POR_PAGINA) : 1;

  function paramsComFiltro(extra: Record<string, string>) {
    const params = new URLSearchParams();
    if (contratoFiltro) params.set("contrato", contratoFiltro);
    if (nucleoFiltro) params.set("nucleo", nucleoFiltro);
    if (ruaFiltro) params.set("rua", ruaFiltro);
    if (busca) params.set("busca", busca);
    Object.entries(extra).forEach(([k, v]) => params.set(k, v));
    return params.toString();
  }

  return (
    <div className="p-6 md:p-8 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-xl font-semibold text-brand-dark">Relatórios</h1>
        <Link href="/relatorios/novo" className="botao-primario">
          Novo relatório
        </Link>
      </div>
      <p className="text-sm text-gray-500 mb-6">{count ?? 0} relatório(s) encontrado(s)</p>

      <form className="grid grid-cols-1 sm:grid-cols-4 gap-3 mb-5" method="get">
        <select name="contrato" defaultValue={contratoFiltro} className="campo">
          <option value="">Todos os contratos</option>
          {contratos.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
        <select name="nucleo" defaultValue={nucleoFiltro} className="campo">
          <option value="">Todos os núcleos</option>
          {nucleos.map((n) => (
            <option key={n.id} value={n.id}>
              {n.nome}
            </option>
          ))}
        </select>
        <select name="rua" defaultValue={ruaFiltro} className="campo">
          <option value="">Todas as ruas</option>
          {ruas.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nome}
            </option>
          ))}
        </select>
        <input name="busca" defaultValue={busca} placeholder="Buscar número, complemento…" className="campo" />
        <button className="botao-secundario sm:col-span-4 sm:w-fit">Filtrar</button>
      </form>

      {error && <p className="text-sm text-red-600">{error.message}</p>}

      <div className="overflow-x-auto rounded-2xl border border-border-subtle">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border-subtle text-left text-gray-500">
              <th className="px-4 py-2.5 font-medium">Endereço</th>
              <th className="px-4 py-2.5 font-medium">Contrato</th>
              <th className="px-4 py-2.5 font-medium">Núcleo</th>
              <th className="px-4 py-2.5 font-medium">Serviço</th>
              <th className="px-4 py-2.5 font-medium">Hidrômetro</th>
              <th className="px-4 py-2.5 font-medium">Fotos</th>
              <th className="px-4 py-2.5 font-medium">Período</th>
              <th className="px-4 py-2.5 font-medium">Ações</th>
            </tr>
          </thead>
          <tbody>
            {(data ?? []).length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-gray-400">
                  Nenhum relatório encontrado.
                </td>
              </tr>
            )}
            {(data ?? []).map((r) => {
              const rel = r as unknown as {
                id: string;
                numero: string;
                complemento: string | null;
                hidrometros: string[];
                data_inicio: string | null;
                data_fim: string | null;
                contrato: { id: string; nome: string } | null;
                nucleo: { id: string; nome: string } | null;
                rua: { id: string; nome: string } | null;
                tipo_servico: { id: string; nome: string } | null;
                fotos: { count: number }[];
              };
              return (
                <tr key={rel.id} className="border-b border-border-subtle last:border-0 align-top">
                  <td className="px-4 py-3 max-w-[220px]">
                    <p className="font-medium text-gray-800 break-words">
                      {rel.rua?.nome}, Nº {rel.numero}
                      {rel.complemento ? ` ${rel.complemento}` : ""}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-gray-600">{rel.contrato?.nome}</td>
                  <td className="px-4 py-3 text-gray-600">{rel.nucleo?.nome}</td>
                  <td className="px-4 py-3 text-gray-600">{rel.tipo_servico?.nome}</td>
                  <td className="px-4 py-3 text-gray-600 max-w-[140px] break-words">
                    {rel.hidrometros?.join(", ") || "—"}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{rel.fotos?.[0]?.count ?? 0}</td>
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                    {rel.data_inicio ?? "—"} {rel.data_fim ? `→ ${rel.data_fim}` : ""}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link href={`/relatorios/${rel.id}`} className="text-brand-dark underline text-xs">
                        Ver
                      </Link>
                      <QuickAddFotos relatorioId={rel.id} />
                      <a href={`/api/relatorios/${rel.id}/pdf`} className="text-brand-dark underline text-xs">
                        PDF
                      </a>
                      <a href={`/api/relatorios/${rel.id}/docx`} className="text-brand-dark underline text-xs">
                        Word
                      </a>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalPaginas > 1 && (
        <div className="flex items-center justify-center gap-2 mt-5 text-sm">
          {Array.from({ length: totalPaginas }, (_, i) => i + 1).map((p) => (
            <Link
              key={p}
              href={`/relatorios?${paramsComFiltro({ pagina: String(p) })}`}
              className={`h-8 w-8 flex items-center justify-center rounded-lg ${
                p === pagina ? "bg-brand text-white" : "text-gray-500 hover:bg-gray-50"
              }`}
            >
              {p}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
