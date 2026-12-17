"use client";

import { useState } from "react";
import { ModeloEditor, type ModeloParaEditar } from "./modelo-editor";
import { MODELO_PDF_CONFIG_PADRAO } from "@/types/db";
import type { Contrato, TipoServico } from "@/types/db";

export interface ModeloListado {
  id: string;
  nome: string;
  contrato_id: string | null;
  tipo_servico_id: string | null;
  config: typeof MODELO_PDF_CONFIG_PADRAO;
  logoUrl: string | null;
  contratoNome: string | null;
  tipoServicoNome: string | null;
}

export function ModelosPdfClient({
  modelos,
  contratos,
  tipos,
}: {
  modelos: ModeloListado[];
  contratos: Contrato[];
  tipos: TipoServico[];
}) {
  const [editando, setEditando] = useState<ModeloParaEditar | null>(null);

  function novo() {
    setEditando({ id: null, nome: "", contrato_id: null, tipo_servico_id: null, config: MODELO_PDF_CONFIG_PADRAO, logoUrl: null });
  }

  function editar(m: ModeloListado) {
    setEditando({ id: m.id, nome: m.nome, contrato_id: m.contrato_id, tipo_servico_id: m.tipo_servico_id, config: m.config, logoUrl: m.logoUrl });
  }

  if (editando) {
    return (
      <ModeloEditor modelo={editando} contratos={contratos} tipos={tipos} onFechar={() => setEditando(null)} />
    );
  }

  const geral = modelos.filter((m) => !m.contrato_id);
  const porContrato = new Map<string, ModeloListado[]>();
  for (const m of modelos) {
    if (!m.contrato_id) continue;
    if (!porContrato.has(m.contrato_id)) porContrato.set(m.contrato_id, []);
    porContrato.get(m.contrato_id)!.push(m);
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button className="botao-primario" onClick={novo}>
          + Novo modelo
        </button>
      </div>

      <Secao titulo="Padrão geral" modelos={geral} onEditar={editar} />

      {contratos.map((c) => {
        const lista = porContrato.get(c.id);
        if (!lista || lista.length === 0) return null;
        return <Secao key={c.id} titulo={`Contrato: ${c.nome}`} modelos={lista} onEditar={editar} />;
      })}

      {modelos.length === 0 && (
        <p className="text-sm text-gray-500">
          Nenhum modelo cadastrado ainda. Sem modelos, os documentos são gerados com um padrão embutido.
        </p>
      )}
    </div>
  );
}

function Secao({
  titulo,
  modelos,
  onEditar,
}: {
  titulo: string;
  modelos: ModeloListado[];
  onEditar: (m: ModeloListado) => void;
}) {
  if (modelos.length === 0) return null;
  return (
    <div className="bg-white border border-border-subtle rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-border-subtle font-medium text-sm text-brand-dark">{titulo}</div>
      <ul>
        {modelos.map((m) => (
          <li key={m.id} className="px-4 py-3 border-t border-border-subtle first:border-t-0 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-800">{m.nome}</p>
              <p className="text-xs text-gray-500">
                {m.tipoServicoNome ? `Tipo de serviço: ${m.tipoServicoNome}` : "Padrão (todos os tipos de serviço)"}
              </p>
            </div>
            <button className="botao-secundario" onClick={() => onEditar(m)}>
              Editar
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
