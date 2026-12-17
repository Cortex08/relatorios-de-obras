"use client";

import { useMemo, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import type { Contrato, Nucleo, Rua, TipoServico } from "@/types/db";
import {
  criarContrato,
  excluirContrato,
  criarNucleo,
  excluirNucleo,
  criarRua,
  excluirRua,
  criarTipoServico,
  excluirTipoServico,
} from "@/app/actions/cadastros";

type Aba = "contratos" | "nucleos" | "ruas" | "servicos";

const ABAS: { id: Aba; label: string }[] = [
  { id: "contratos", label: "Contratos" },
  { id: "nucleos", label: "Núcleos" },
  { id: "ruas", label: "Ruas" },
  { id: "servicos", label: "Tipos de serviço" },
];

export function CadastrosClient({
  contratosIniciais,
  nucleosIniciais,
  ruasIniciais,
  tiposIniciais,
}: {
  contratosIniciais: Contrato[];
  nucleosIniciais: Nucleo[];
  ruasIniciais: Rua[];
  tiposIniciais: TipoServico[];
}) {
  const [aba, setAba] = useState<Aba>("contratos");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, startTransition] = useTransition();

  // os dados vêm do servidor; revalidatePath já atualiza em navegações,
  // mas para refletir na hora usamos router.refresh via reload leve do estado local
  const [contratos, setContratos] = useState(contratosIniciais);
  const [nucleos, setNucleos] = useState(nucleosIniciais);
  const [ruas, setRuas] = useState(ruasIniciais);
  const [tipos, setTipos] = useState(tiposIniciais);

  const [contratoFiltro, setContratoFiltro] = useState<string>("");
  const [nucleoFiltro, setNucleoFiltro] = useState<string>("");

  const nucleosDoContrato = useMemo(
    () => (contratoFiltro ? nucleos.filter((n) => n.contrato_id === contratoFiltro) : nucleos),
    [nucleos, contratoFiltro]
  );
  const ruasDoNucleo = useMemo(
    () => (nucleoFiltro ? ruas.filter((r) => r.nucleo_id === nucleoFiltro) : ruas),
    [ruas, nucleoFiltro]
  );

  function nomeContrato(id: string) {
    return contratos.find((c) => c.id === id)?.nome ?? "—";
  }
  function nomeNucleo(id: string) {
    return nucleos.find((n) => n.id === id)?.nome ?? "—";
  }

  return (
    <div>
      <div className="flex gap-1 border-b border-border-subtle mb-6 overflow-x-auto">
        {ABAS.map((a) => (
          <button
            key={a.id}
            onClick={() => {
              setAba(a.id);
              setErro(null);
            }}
            className={`px-3.5 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap ${
              aba === a.id ? "border-brand text-brand-dark" : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {a.label}
          </button>
        ))}
      </div>

      {erro && (
        <div className="mb-4 rounded-lg bg-red-50 border border-red-100 px-3 py-2 text-sm text-red-600">
          {erro}
        </div>
      )}

      {aba === "contratos" && (
        <div className="space-y-6">
          <form
            action={(fd) =>
              startTransition(async () => {
                setErro(null);
                const r = await criarContrato(fd);
                if (!r.ok) setErro(r.erro ?? "Erro ao criar contrato.");
                else window.location.reload();
              })
            }
            className="grid grid-cols-1 sm:grid-cols-[2fr_1fr_auto] gap-3 rounded-2xl border border-border-subtle p-4"
          >
            <input name="nome" required placeholder="Nome do contrato" className="campo" />
            <input name="codigo" required placeholder="Código" className="campo" />
            <button disabled={pendente} className="botao-primario">
              Adicionar
            </button>
          </form>

          <ListaSimples
            itens={contratos}
            render={(c) => (
              <>
                <span className="font-medium text-gray-800">{c.nome}</span>
                <span className="text-gray-400 text-sm ml-2">{c.codigo}</span>
              </>
            )}
            onExcluir={(id) =>
              startTransition(async () => {
                setErro(null);
                const r = await excluirContrato(id);
                if (!r.ok) setErro(r.erro ?? "Erro ao excluir.");
                else setContratos((prev) => prev.filter((x) => x.id !== id));
              })
            }
          />
        </div>
      )}

      {aba === "nucleos" && (
        <div className="space-y-6">
          <form
            action={(fd) =>
              startTransition(async () => {
                setErro(null);
                const r = await criarNucleo(fd);
                if (!r.ok) setErro(r.erro ?? "Erro ao criar núcleo.");
                else window.location.reload();
              })
            }
            className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-border-subtle p-4"
          >
            <select name="contrato_id" required className="campo sm:col-span-2">
              <option value="">Selecione o contrato…</option>
              {contratos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
            <input name="nome" required placeholder="Nome do núcleo" className="campo" />
            <input name="bairro" placeholder="Bairro" className="campo" />
            <input name="cidade" placeholder="Cidade" className="campo" />
            <button disabled={pendente} className="botao-primario sm:col-span-2">
              Adicionar
            </button>
          </form>

          <select
            value={contratoFiltro}
            onChange={(e) => setContratoFiltro(e.target.value)}
            className="campo max-w-xs"
          >
            <option value="">Filtrar por contrato…</option>
            {contratos.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>

          <ListaSimples
            itens={nucleosDoContrato}
            render={(n) => (
              <>
                <span className="font-medium text-gray-800">{n.nome}</span>
                <span className="text-gray-400 text-sm ml-2">
                  {nomeContrato(n.contrato_id)}
                  {n.bairro ? ` · ${n.bairro}` : ""}
                </span>
              </>
            )}
            onExcluir={(id) =>
              startTransition(async () => {
                setErro(null);
                const r = await excluirNucleo(id);
                if (!r.ok) setErro(r.erro ?? "Erro ao excluir.");
                else setNucleos((prev) => prev.filter((x) => x.id !== id));
              })
            }
          />
        </div>
      )}

      {aba === "ruas" && (
        <div className="space-y-6">
          <form
            action={(fd) =>
              startTransition(async () => {
                setErro(null);
                const r = await criarRua(fd);
                if (!r.ok) setErro(r.erro ?? "Erro ao criar rua.");
                else window.location.reload();
              })
            }
            className="grid grid-cols-1 sm:grid-cols-[2fr_1fr] gap-3 rounded-2xl border border-border-subtle p-4"
          >
            <select name="nucleo_id" required className="campo">
              <option value="">Selecione o núcleo…</option>
              {nucleos.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.nome} ({nomeContrato(n.contrato_id)})
                </option>
              ))}
            </select>
            <input name="nome" required placeholder="Nome completo da rua" className="campo" />
            <button disabled={pendente} className="botao-primario sm:col-span-2">
              Adicionar
            </button>
          </form>

          <select
            value={nucleoFiltro}
            onChange={(e) => setNucleoFiltro(e.target.value)}
            className="campo max-w-xs"
          >
            <option value="">Filtrar por núcleo…</option>
            {nucleos.map((n) => (
              <option key={n.id} value={n.id}>
                {n.nome}
              </option>
            ))}
          </select>

          <ListaSimples
            itens={ruasDoNucleo}
            render={(r) => (
              <>
                <span className="font-medium text-gray-800 break-words">{r.nome}</span>
                <span className="text-gray-400 text-sm ml-2">{nomeNucleo(r.nucleo_id)}</span>
              </>
            )}
            onExcluir={(id) =>
              startTransition(async () => {
                setErro(null);
                const r = await excluirRua(id);
                if (!r.ok) setErro(r.erro ?? "Erro ao excluir.");
                else setRuas((prev) => prev.filter((x) => x.id !== id));
              })
            }
          />
        </div>
      )}

      {aba === "servicos" && (
        <div className="space-y-6">
          <form
            action={(fd) =>
              startTransition(async () => {
                setErro(null);
                const r = await criarTipoServico(fd);
                if (!r.ok) setErro(r.erro ?? "Erro ao criar tipo de serviço.");
                else window.location.reload();
              })
            }
            className="grid grid-cols-1 sm:grid-cols-[2fr_auto] gap-3 rounded-2xl border border-border-subtle p-4"
          >
            <input name="nome" required placeholder="Ex: Ligação de esgoto" className="campo" />
            <button disabled={pendente} className="botao-primario">
              Adicionar
            </button>
          </form>

          <ListaSimples
            itens={tipos}
            render={(t) => <span className="font-medium text-gray-800">{t.nome}</span>}
            onExcluir={(id) =>
              startTransition(async () => {
                setErro(null);
                const r = await excluirTipoServico(id);
                if (!r.ok) setErro(r.erro ?? "Erro ao excluir.");
                else setTipos((prev) => prev.filter((x) => x.id !== id));
              })
            }
          />
        </div>
      )}
    </div>
  );
}

function ListaSimples<T extends { id: string }>({
  itens,
  render,
  onExcluir,
}: {
  itens: T[];
  render: (item: T) => React.ReactNode;
  onExcluir: (id: string) => void;
}) {
  if (itens.length === 0) {
    return <p className="text-sm text-gray-400 py-6 text-center">Nenhum registro ainda.</p>;
  }
  return (
    <ul className="divide-y divide-border-subtle rounded-2xl border border-border-subtle">
      {itens.map((item) => (
        <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">{render(item)}</div>
          <button
            onClick={() => {
              if (confirm("Excluir este registro?")) onExcluir(item.id);
            }}
            className="text-gray-400 hover:text-red-600 shrink-0"
            aria-label="Excluir"
          >
            <Trash2 size={16} />
          </button>
        </li>
      ))}
    </ul>
  );
}
