"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QuickAddFotos } from "./quick-add-fotos";
import { excluirRelatoriosLote } from "@/app/actions/relatorios";

export interface LinhaRelatorio {
  id: string;
  numero: string;
  complemento: string | null;
  hidrometros: string[];
  data_inicio: string | null;
  data_fim: string | null;
  contratoNome: string | null;
  nucleoNome: string | null;
  ruaNome: string | null;
  tipoServicoNome: string | null;
  fotosCount: number;
}

export function RelatoriosTabelaCliente({
  linhas,
  queryStringFiltros,
  totalFiltrado,
}: {
  linhas: LinhaRelatorio[];
  queryStringFiltros: string;
  totalFiltrado: number;
}) {
  const router = useRouter();
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [excluindo, setExcluindo] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const todasSelecionadas = linhas.length > 0 && linhas.every((l) => selecionados.has(l.id));

  function alternar(id: string) {
    setSelecionados((prev) => {
      const novo = new Set(prev);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  function alternarTodas() {
    setSelecionados((prev) => {
      if (todasSelecionadas) return new Set();
      const novo = new Set(prev);
      linhas.forEach((l) => novo.add(l.id));
      return novo;
    });
  }

  const idsSelecionados = useMemo(() => [...selecionados], [selecionados]);

  async function excluirSelecionados() {
    if (idsSelecionados.length === 0) return;
    if (!confirm(`Excluir ${idsSelecionados.length} relatório(s) selecionado(s)? Essa ação não pode ser desfeita.`)) return;
    setExcluindo(true);
    setMensagem(null);
    const resultado = await excluirRelatoriosLote(idsSelecionados);
    setExcluindo(false);
    setSelecionados(new Set());
    setMensagem(
      `${resultado.excluidos} de ${resultado.total} excluído(s).` +
        (resultado.falhas.length > 0 ? ` ${resultado.falhas.length} falharam.` : "")
    );
    router.refresh();
  }

  const linkZipSelecionados = `/api/relatorios/export-zip?ids=${idsSelecionados.join(",")}&tipo=ambos`;
  const linkZipTodosFiltrados = `/api/relatorios/export-zip?todos=1&tipo=ambos${queryStringFiltros ? `&${queryStringFiltros}` : ""}`;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <label className="flex items-center gap-2 text-xs text-gray-500">
          <input type="checkbox" checked={todasSelecionadas} onChange={alternarTodas} />
          Selecionar todos desta página
        </label>

        {idsSelecionados.length > 0 && (
          <>
            <span className="text-xs text-gray-500">{idsSelecionados.length} selecionado(s)</span>
            <a href={linkZipSelecionados} className="botao-secundario text-xs">
              Baixar selecionados (ZIP)
            </a>
            <button className="text-xs text-red-600 hover:underline" onClick={excluirSelecionados} disabled={excluindo}>
              {excluindo ? "Excluindo..." : "Excluir selecionados"}
            </button>
          </>
        )}

        <a href={linkZipTodosFiltrados} className="botao-secundario text-xs ml-auto">
          Baixar todos os filtrados ({totalFiltrado}) em ZIP
        </a>
      </div>

      {mensagem && <p className="text-xs text-gray-600 mb-2">{mensagem}</p>}

      <div className="overflow-x-auto rounded-2xl border border-border-subtle">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border-subtle text-left text-gray-500">
              <th className="px-3 py-2.5 w-8"></th>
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
            {linhas.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-gray-400">
                  Nenhum relatório encontrado.
                </td>
              </tr>
            )}
            {linhas.map((rel) => (
              <tr key={rel.id} className="border-b border-border-subtle last:border-0 align-top">
                <td className="px-3 py-3">
                  <input type="checkbox" checked={selecionados.has(rel.id)} onChange={() => alternar(rel.id)} />
                </td>
                <td className="px-4 py-3 max-w-[220px]">
                  <p className="font-medium text-gray-800 break-words">
                    {rel.ruaNome}, Nº {rel.numero}
                    {rel.complemento ? ` ${rel.complemento}` : ""}
                  </p>
                </td>
                <td className="px-4 py-3 text-gray-600">{rel.contratoNome}</td>
                <td className="px-4 py-3 text-gray-600">{rel.nucleoNome}</td>
                <td className="px-4 py-3 text-gray-600">{rel.tipoServicoNome}</td>
                <td className="px-4 py-3 text-gray-600 max-w-[140px] break-words">{rel.hidrometros?.join(", ") || "—"}</td>
                <td className="px-4 py-3 text-gray-600">{rel.fotosCount}</td>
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
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
