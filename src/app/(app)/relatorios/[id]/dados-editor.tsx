"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import type { Contrato, TipoServico } from "@/types/db";
import { atualizarDadosRelatorio, excluirRelatorio } from "@/app/actions/relatorios";

interface RelatorioResumo {
  id: string;
  numero: string;
  complemento: string | null;
  hidrometros: string[];
  data_inicio: string | null;
  data_fim: string | null;
  tipo_servico: { id: string };
}

export function DadosRelatorioEditor({
  relatorio,
  tipos,
}: {
  relatorio: RelatorioResumo;
  contratos: Contrato[];
  tipos: TipoServico[];
}) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [pendente, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  function salvar(formData: FormData) {
    setErro(null);
    startTransition(async () => {
      const r = await atualizarDadosRelatorio(relatorio.id, formData);
      if (!r.ok) {
        setErro(r.erro ?? "Erro ao salvar.");
        return;
      }
      setEditando(false);
      router.refresh();
    });
  }

  function excluir() {
    if (!confirm("Excluir este relatório e todas as fotos vinculadas? Essa ação não pode ser desfeita.")) return;
    startTransition(async () => {
      const r = await excluirRelatorio(relatorio.id);
      if (!r.ok) {
        setErro(r.erro ?? "Erro ao excluir.");
        return;
      }
      router.push("/relatorios");
    });
  }

  if (!editando) {
    return (
      <section className="rounded-2xl border border-border-subtle p-5 flex items-center justify-between flex-wrap gap-3">
        <div className="text-sm text-gray-600">
          <p>
            Período: {relatorio.data_inicio ?? "—"} {relatorio.data_fim ? `→ ${relatorio.data_fim}` : ""}
          </p>
          <p>Hidrômetro(s): {relatorio.hidrometros.join(", ") || "—"}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setEditando(true)} className="botao-secundario text-xs">
            Editar dados
          </button>
          <button onClick={excluir} className="botao-secundario text-xs text-red-600 inline-flex items-center gap-1">
            <Trash2 size={13} /> Excluir relatório
          </button>
        </div>
        {erro && <p className="text-xs text-red-600 w-full">{erro}</p>}
      </section>
    );
  }

  return (
    <form action={salvar} className="rounded-2xl border border-border-subtle p-5 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input name="numero" defaultValue={relatorio.numero} required placeholder="Número" className="campo" />
        <input
          name="complemento"
          defaultValue={relatorio.complemento ?? ""}
          placeholder="Complemento"
          className="campo"
        />
        <select name="tipo_servico_id" defaultValue={relatorio.tipo_servico.id} required className="campo sm:col-span-2">
          {tipos.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nome}
            </option>
          ))}
        </select>
        <input
          name="hidrometros"
          defaultValue={relatorio.hidrometros.join(", ")}
          placeholder="Hidrômetro(s), separados por vírgula"
          className="campo sm:col-span-2"
        />
        <input type="date" name="data_inicio" defaultValue={relatorio.data_inicio ?? ""} className="campo" />
        <input type="date" name="data_fim" defaultValue={relatorio.data_fim ?? ""} className="campo" />
      </div>
      {erro && <p className="text-xs text-red-600">{erro}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pendente} className="botao-primario text-sm">
          {pendente ? "Salvando…" : "Salvar"}
        </button>
        <button type="button" onClick={() => setEditando(false)} className="botao-secundario text-sm">
          Cancelar
        </button>
      </div>
    </form>
  );
}
