"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { adicionarFotos } from "@/app/actions/relatorios";

export function QuickAddFotos({ relatorioId }: { relatorioId: string }) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  async function enviar() {
    if (arquivos.length === 0) return;
    setErro(null);
    setEnviando(true);

    const fd = new FormData();
    fd.set("quantidade_fotos", String(arquivos.length));
    arquivos.forEach((f, i) => {
      fd.set(`foto_${i}`, f);
      fd.set(`descricao_${i}`, "");
      fd.set(`manual_${i}`, "false");
      fd.set(`hidrometro_${i}`, "false");
    });

    startTransition(async () => {
      const r = await adicionarFotos(relatorioId, fd);
      setEnviando(false);
      if (!r.ok) {
        setErro(r.erro ?? "Erro ao enviar fotos.");
        return;
      }
      setAberto(false);
      setArquivos([]);
      router.refresh();
    });
  }

  return (
    <>
      <button onClick={() => setAberto(true)} className="text-brand-dark underline text-xs inline-flex items-center gap-1">
        <Camera size={13} /> Adicionar fotos
      </button>

      {aberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/30" onClick={() => !enviando && setAberto(false)} />
          <div className="relative bg-white rounded-2xl border border-border-subtle p-5 w-full max-w-sm shadow-xl space-y-3">
            <h3 className="text-sm font-semibold text-gray-700">Adicionar fotos ao relatório</h3>
            <input
              ref={inputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              multiple
              onChange={(e) => setArquivos(e.target.files ? Array.from(e.target.files) : [])}
              className="text-sm w-full"
            />
            {arquivos.length > 0 && (
              <p className="text-xs text-gray-500">{arquivos.length} arquivo(s) selecionado(s)</p>
            )}
            {erro && <p className="text-xs text-red-600">{erro}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button className="botao-secundario" onClick={() => setAberto(false)} disabled={enviando}>
                Cancelar
              </button>
              <button
                className="botao-primario"
                onClick={enviar}
                disabled={enviando || pendente || arquivos.length === 0}
              >
                {enviando || pendente ? "Enviando…" : "Enviar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
