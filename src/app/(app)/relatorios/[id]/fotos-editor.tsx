"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, ArrowDown, Trash2, Gauge, Camera } from "lucide-react";
import type { Foto } from "@/types/db";
import {
  adicionarFotos,
  excluirFoto,
  atualizarDescricaoFoto,
  alternarHidrometroFoto,
  moverFoto,
} from "@/app/actions/relatorios";

type FotoComUrl = Foto & { url: string };

export function FotosEditor({ relatorioId, fotosIniciais }: { relatorioId: string; fotosIniciais: FotoComUrl[] }) {
  const router = useRouter();
  const [pendente, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  function rodar(acao: () => Promise<{ ok: boolean; erro?: string }>) {
    setErro(null);
    startTransition(async () => {
      const r = await acao();
      if (!r.ok) setErro(r.erro ?? "Erro ao atualizar.");
      router.refresh();
    });
  }

  async function enviarNovasFotos(arquivos: FileList) {
    const fd = new FormData();
    fd.set("quantidade_fotos", String(arquivos.length));
    Array.from(arquivos).forEach((f, i) => {
      fd.set(`foto_${i}`, f);
      fd.set(`descricao_${i}`, "");
      fd.set(`manual_${i}`, "false");
      fd.set(`hidrometro_${i}`, "false");
    });
    rodar(() => adicionarFotos(relatorioId, fd));
  }

  return (
    <section className="rounded-2xl border border-border-subtle p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-700">Fotos ({fotosIniciais.length})</h2>
        <button
          onClick={() => inputRef.current?.click()}
          className="botao-secundario text-xs inline-flex items-center gap-1.5"
        >
          <Camera size={14} /> Adicionar foto
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => e.target.files && enviarNovasFotos(e.target.files)}
        />
      </div>

      {erro && <p className="text-xs text-red-600">{erro}</p>}

      {fotosIniciais.length === 0 ? (
        <p className="text-sm text-gray-400 py-6 text-center">Nenhuma foto ainda.</p>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {fotosIniciais.map((f, i) => (
            <li key={f.id} className="rounded-xl border border-border-subtle overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.url} alt="" className="w-full h-40 object-cover" />
              <div className="p-2.5 space-y-2">
                <input
                  defaultValue={f.descricao ?? ""}
                  onBlur={(e) => {
                    if (e.target.value !== f.descricao) {
                      rodar(() => atualizarDescricaoFoto(relatorioId, f.id, e.target.value));
                    }
                  }}
                  className="campo w-full text-sm"
                  placeholder="Descrição"
                />
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs text-gray-500">
                    <input
                      type="checkbox"
                      defaultChecked={f.is_hidrometro}
                      onChange={(e) => rodar(() => alternarHidrometroFoto(relatorioId, f.id, e.target.checked))}
                    />
                    <Gauge size={13} /> Hidrômetro
                  </label>
                  <div className="flex items-center gap-1">
                    <button
                      disabled={pendente || i === 0}
                      onClick={() => rodar(() => moverFoto(relatorioId, f.id, "cima"))}
                      className="text-gray-400 hover:text-gray-600 disabled:opacity-30"
                      aria-label="Mover para cima"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      disabled={pendente || i === fotosIniciais.length - 1}
                      onClick={() => rodar(() => moverFoto(relatorioId, f.id, "baixo"))}
                      className="text-gray-400 hover:text-gray-600 disabled:opacity-30"
                      aria-label="Mover para baixo"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      onClick={() => {
                        if (confirm("Remover esta foto?")) rodar(() => excluirFoto(relatorioId, f.id));
                      }}
                      className="text-gray-400 hover:text-red-600"
                      aria-label="Excluir"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
