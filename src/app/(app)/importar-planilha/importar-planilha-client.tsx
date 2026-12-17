"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { importarPlanilha, type LinhaResultado } from "@/app/actions/planilha";
import type { Contrato, Nucleo, TipoServico } from "@/types/db";

export function ImportarPlanilhaClient({
  contratos,
  nucleos,
  tipos,
}: {
  contratos: Contrato[];
  nucleos: Nucleo[];
  tipos: TipoServico[];
}) {
  const [contratoId, setContratoId] = useState("");
  const [nucleoId, setNucleoId] = useState("");
  const [tipoServicoId, setTipoServicoId] = useState("");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<LinhaResultado[] | null>(null);
  const [limitado, setLimitado] = useState(false);

  const nucleosDoContrato = useMemo(() => nucleos.filter((n) => n.contrato_id === contratoId), [nucleos, contratoId]);

  const resumo = useMemo(() => {
    if (!resultado) return null;
    const criados = resultado.filter((l) => l.resultado.status === "criado").length;
    const duplicados = resultado.filter((l) => l.resultado.status === "duplicado").length;
    const erros = resultado.filter((l) => l.resultado.status === "erro").length;
    return { criados, duplicados, erros };
  }, [resultado]);

  async function enviar() {
    setErro(null);
    setResultado(null);
    if (!contratoId || !nucleoId || !tipoServicoId) {
      setErro("Selecione contrato, núcleo e tipo de serviço padrão.");
      return;
    }
    if (!arquivo) {
      setErro("Selecione um arquivo .xlsx.");
      return;
    }

    setEnviando(true);
    const fd = new FormData();
    fd.set("contrato_id", contratoId);
    fd.set("nucleo_id", nucleoId);
    fd.set("tipo_servico_id", tipoServicoId);
    fd.set("data_inicio", dataInicio);
    fd.set("data_fim", dataFim);
    fd.set("arquivo", arquivo);

    try {
      const resposta = await importarPlanilha(fd);
      if (!resposta.ok) {
        setErro(resposta.erro ?? "Erro desconhecido ao importar.");
      } else {
        setResultado(resposta.linhas ?? []);
        setLimitado(!!resposta.limitado);
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro desconhecido.");
    }
    setEnviando(false);
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-border-subtle rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Contrato</label>
            <select
              className="campo w-full"
              value={contratoId}
              onChange={(e) => {
                setContratoId(e.target.value);
                setNucleoId("");
              }}
            >
              <option value="">Selecione</option>
              {contratos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Núcleo</label>
            <select className="campo w-full" value={nucleoId} onChange={(e) => setNucleoId(e.target.value)} disabled={!contratoId}>
              <option value="">Selecione</option>
              {nucleosDoContrato.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Tipo de serviço (padrão)</label>
            <select className="campo w-full" value={tipoServicoId} onChange={(e) => setTipoServicoId(e.target.value)}>
              <option value="">Selecione</option>
              {tipos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Início (padrão)</label>
              <input type="date" className="campo w-full" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Fim (padrão)</label>
              <input type="date" className="campo w-full" value={dataFim} onChange={(e) => setDataFim(e.target.value)} />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Arquivo (.xlsx)</label>
          <input
            type="file"
            accept=".xlsx"
            className="text-sm"
            onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
          />
        </div>

        {erro && <p className="text-sm text-red-600">{erro}</p>}

        <button className="botao-primario" onClick={enviar} disabled={enviando}>
          {enviando ? "Importando..." : "Importar planilha"}
        </button>
      </div>

      {resultado && (
        <div className="bg-white border border-border-subtle rounded-xl overflow-hidden">
          <div className="p-4 border-b border-border-subtle text-sm text-gray-600">
            {resultado.length} linha(s) processada(s)
            {resumo && (
              <span className="ml-2">
                — <span className="text-green-700">{resumo.criados} criado(s)</span>,{" "}
                <span className="text-amber-700">{resumo.duplicados} duplicado(s)</span>,{" "}
                <span className="text-red-700">{resumo.erros} com erro</span>
              </span>
            )}
            {limitado && (
              <div className="text-amber-700 mt-1">
                A planilha tem mais linhas do que o limite processado por importação (300). Divida o restante em
                outra importação.
              </div>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                <tr>
                  <th className="text-left p-3">Linha</th>
                  <th className="text-left p-3">Endereço</th>
                  <th className="text-left p-3">Status</th>
                  <th className="text-left p-3">Detalhe</th>
                </tr>
              </thead>
              <tbody>
                {resultado.map((l) => (
                  <tr key={l.linha} className="border-t border-border-subtle">
                    <td className="p-3 text-gray-500">{l.linha}</td>
                    <td className="p-3 text-gray-700">{l.endereco}</td>
                    <td className="p-3">
                      <StatusBadge status={l.resultado.status} />
                    </td>
                    <td className="p-3 text-xs text-gray-500">
                      {l.resultado.erro}
                      {l.resultado.relatorioId && (
                        <Link href={`/relatorios/${l.resultado.relatorioId}`} className="text-brand hover:underline block">
                          Ver relatório
                        </Link>
                      )}
                      {l.resultado.duplicadoDe && (
                        <Link
                          href={`/relatorios/${l.resultado.duplicadoDe.relatorioId}`}
                          className="text-brand hover:underline block"
                        >
                          Ver relatório existente
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: "criado" | "duplicado" | "erro" }) {
  const estilos: Record<string, string> = {
    criado: "bg-green-100 text-green-700",
    duplicado: "bg-amber-100 text-amber-700",
    erro: "bg-red-100 text-red-700",
  };
  const rotulos: Record<string, string> = { criado: "Criado", duplicado: "Duplicado", erro: "Erro" };
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${estilos[status]}`}>
      {rotulos[status]}
    </span>
  );
}
