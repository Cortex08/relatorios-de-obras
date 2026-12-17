"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { GripVertical, X, UploadCloud, Gauge } from "lucide-react";
import type { Contrato, Nucleo, Rua, TipoServico } from "@/types/db";
import { calcularOrdemELegendas, type FotoParaOrdenar } from "@/lib/parsing/legendas";
import { criarRelatorioComFotos } from "@/app/actions/relatorios";
import { reconhecerEnderecoPorFoto, type SugestaoEndereco } from "@/app/actions/ia";

interface FotoLocal {
  id: string;
  arquivo: File;
  preview: string;
  descricao: string;
  manual: boolean;
  isHidrometro: boolean;
}

export function NovoRelatorioForm({
  contratos,
  nucleos,
  ruas,
  tipos,
}: {
  contratos: Contrato[];
  nucleos: Nucleo[];
  ruas: Rua[];
  tipos: TipoServico[];
}) {
  const router = useRouter();
  const [pendente, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  const [contratoId, setContratoId] = useState("");
  const [nucleoId, setNucleoId] = useState("");
  const [ruaId, setRuaId] = useState("");
  const [numero, setNumero] = useState("");
  const [complemento, setComplemento] = useState("");
  const [tipoServicoId, setTipoServicoId] = useState("");
  const [hidrometrosTexto, setHidrometrosTexto] = useState("");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");

  const [fotos, setFotos] = useState<FotoLocal[]>([]);
  const [arrastandoZona, setArrastandoZona] = useState(false);
  const [indiceArrastado, setIndiceArrastado] = useState<number | null>(null);

  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [duplicado, setDuplicado] = useState<{ relatorioId: string; numero: string; complemento: string | null } | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  const [iaCarregando, setIaCarregando] = useState(false);
  const [iaSugestao, setIaSugestao] = useState<SugestaoEndereco | null>(null);

  const nucleosFiltrados = useMemo(
    () => nucleos.filter((n) => n.contrato_id === contratoId),
    [nucleos, contratoId]
  );
  const ruasFiltradas = useMemo(() => ruas.filter((r) => r.nucleo_id === nucleoId), [ruas, nucleoId]);

  const legendas = useMemo(() => {
    const paraOrdenar: FotoParaOrdenar[] = fotos.map((f) => ({
      id: f.id,
      descricao: f.manual ? f.descricao : null,
      descricaoAutomatica: !f.manual,
      isHidrometro: f.isHidrometro,
    }));
    return calcularOrdemELegendas(paraOrdenar);
  }, [fotos]);

  function legendaDe(id: string) {
    return legendas.find((l) => l.id === id)?.descricaoCalculada ?? "";
  }

  function adicionarArquivos(lista: FileList | File[]) {
    const novas: FotoLocal[] = Array.from(lista).map((arquivo) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      arquivo,
      preview: URL.createObjectURL(arquivo),
      descricao: "",
      manual: false,
      isHidrometro: false,
    }));
    setFotos((prev) => [...prev, ...novas]);
  }

  function removerFoto(id: string) {
    setFotos((prev) => prev.filter((f) => f.id !== id));
  }

  function atualizarFoto(id: string, patch: Partial<FotoLocal>) {
    setFotos((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  }

  async function reconhecerPorIa() {
    if (fotos.length === 0) return;
    setIaCarregando(true);
    setIaSugestao(null);
    const fd = new FormData();
    fd.set("foto", fotos[0].arquivo);
    const resultado = await reconhecerEnderecoPorFoto(fd);
    setIaSugestao(resultado);
    setIaCarregando(false);
  }

  function aplicarRuaSugerida() {
    if (!iaSugestao?.rua) return;
    const encontrada = ruasFiltradas.find((r) => r.nome.trim().toLowerCase() === iaSugestao.rua!.trim().toLowerCase());
    if (encontrada && !ruaId) setRuaId(encontrada.id);
  }

  function aplicarNumeroSugerido() {
    if (!iaSugestao?.numero) return;
    if (!numero) setNumero(iaSugestao.numero);
  }

  function onDropReorder(indiceDestino: number) {
    if (indiceArrastado === null || indiceArrastado === indiceDestino) return;
    setFotos((prev) => {
      const copia = [...prev];
      const [movido] = copia.splice(indiceArrastado, 1);
      copia.splice(indiceDestino, 0, movido);
      return copia;
    });
    setIndiceArrastado(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setAviso(null);
    setDuplicado(null);
    setSucesso(null);

    if (!contratoId || !nucleoId || !ruaId || !numero || !tipoServicoId) {
      setErro("Preencha contrato, núcleo, rua, número e tipo de serviço.");
      return;
    }
    if (dataInicio && dataFim && dataFim < dataInicio) {
      setErro("A data de término não pode ser anterior à data de início.");
      return;
    }

    const fd = new FormData();
    fd.set("contrato_id", contratoId);
    fd.set("nucleo_id", nucleoId);
    fd.set("rua_id", ruaId);
    fd.set("numero", numero);
    fd.set("complemento", complemento);
    fd.set("tipo_servico_id", tipoServicoId);
    fd.set("hidrometros", hidrometrosTexto);
    fd.set("data_inicio", dataInicio);
    fd.set("data_fim", dataFim);
    fd.set("quantidade_fotos", String(fotos.length));

    fotos.forEach((f, i) => {
      fd.set(`foto_${i}`, f.arquivo);
      fd.set(`descricao_${i}`, legendaDe(f.id));
      fd.set(`manual_${i}`, String(f.manual));
      fd.set(`hidrometro_${i}`, String(f.isHidrometro));
    });

    startTransition(async () => {
      const resultado = await criarRelatorioComFotos(fd);

      if (!resultado.ok) {
        if (resultado.duplicado) {
          setDuplicado(resultado.duplicado);
        }
        setErro(resultado.erro ?? "Não foi possível salvar o relatório.");
        return;
      }

      if (resultado.erro) {
        setAviso(resultado.erro);
      }
      setSucesso("Relatório salvo com sucesso.");
      setTimeout(() => router.push("/relatorios"), 900);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {/* Identificação do imóvel */}
      <section className="rounded-2xl border border-border-subtle p-5 space-y-4">
        <h2 className="text-sm font-semibold text-gray-700">Identificação do imóvel</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select
            value={contratoId}
            onChange={(e) => {
              setContratoId(e.target.value);
              setNucleoId("");
              setRuaId("");
            }}
            required
            className="campo"
          >
            <option value="">Contrato…</option>
            {contratos.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>

          <select
            value={nucleoId}
            onChange={(e) => {
              setNucleoId(e.target.value);
              setRuaId("");
            }}
            required
            disabled={!contratoId}
            className="campo disabled:opacity-50"
          >
            <option value="">Núcleo…</option>
            {nucleosFiltrados.map((n) => (
              <option key={n.id} value={n.id}>
                {n.nome}
              </option>
            ))}
          </select>

          <select
            value={ruaId}
            onChange={(e) => setRuaId(e.target.value)}
            required
            disabled={!nucleoId}
            className="campo sm:col-span-2 disabled:opacity-50"
          >
            <option value="">Rua…</option>
            {ruasFiltradas.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nome}
              </option>
            ))}
          </select>

          <input
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
            required
            placeholder="Número"
            className="campo"
          />
          <input
            value={complemento}
            onChange={(e) => setComplemento(e.target.value)}
            placeholder="Complemento (opcional)"
            className="campo"
          />

          <select
            value={tipoServicoId}
            onChange={(e) => setTipoServicoId(e.target.value)}
            required
            className="campo sm:col-span-2"
          >
            <option value="">Tipo de serviço…</option>
            {tipos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
          </select>

          <input
            value={hidrometrosTexto}
            onChange={(e) => setHidrometrosTexto(e.target.value)}
            placeholder="Hidrômetro(s), separados por vírgula"
            className="campo sm:col-span-2"
          />
        </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={reconhecerPorIa}
            disabled={fotos.length === 0 || iaCarregando}
            className="botao-secundario text-xs"
          >
            {iaCarregando ? "Analisando foto..." : "Reconhecer rua/número por IA (usa a 1ª foto)"}
          </button>
          {fotos.length === 0 && <p className="text-xs text-gray-400 mt-1">Envie ao menos uma foto para usar esta opção.</p>}

          {iaSugestao && (
            <div className="mt-2 rounded-lg border border-border-subtle bg-gray-50 p-3 text-xs space-y-1.5">
              {!iaSugestao.ok ? (
                <p className="text-red-600">{iaSugestao.erro}</p>
              ) : (
                <>
                  <p className="text-gray-500">
                    Confiança: <span className="font-medium">{iaSugestao.confianca}</span>
                    {iaSugestao.observacao ? ` — ${iaSugestao.observacao}` : ""}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span>
                      Rua sugerida: <strong>{iaSugestao.rua ?? "não identificada"}</strong>
                    </span>
                    {iaSugestao.rua && !ruaId && (
                      <button type="button" onClick={aplicarRuaSugerida} className="text-brand underline">
                        Usar
                      </button>
                    )}
                    {iaSugestao.rua && ruaId && <span className="text-gray-400">(rua já selecionada, não sobrescrita)</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span>
                      Número sugerido: <strong>{iaSugestao.numero ?? "não identificado"}</strong>
                    </span>
                    {iaSugestao.numero && !numero && (
                      <button type="button" onClick={aplicarNumeroSugerido} className="text-brand underline">
                        Usar
                      </button>
                    )}
                    {iaSugestao.numero && numero && <span className="text-gray-400">(número já preenchido, não sobrescrito)</span>}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Período */}
      <section className="rounded-2xl border border-border-subtle p-5 space-y-4">
        <h2 className="text-sm font-semibold text-gray-700">Período</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Data de início</label>
            <input
              type="date"
              value={dataInicio}
              onChange={(e) => setDataInicio(e.target.value)}
              className="campo w-full"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Data de término</label>
            <input
              type="date"
              value={dataFim}
              onChange={(e) => setDataFim(e.target.value)}
              className="campo w-full"
            />
          </div>
        </div>
      </section>

      {/* Fotografias */}
      <section className="rounded-2xl border border-border-subtle p-5 space-y-4">
        <h2 className="text-sm font-semibold text-gray-700">Fotografias</h2>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setArrastandoZona(true);
          }}
          onDragLeave={() => setArrastandoZona(false)}
          onDrop={(e) => {
            e.preventDefault();
            setArrastandoZona(false);
            if (e.dataTransfer.files.length > 0) adicionarArquivos(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed py-8 cursor-pointer transition ${
            arrastandoZona ? "border-brand bg-brand/5" : "border-border-subtle hover:border-brand/50"
          }`}
        >
          <UploadCloud className="text-brand" size={28} />
          <p className="text-sm text-gray-500">Arraste imagens aqui ou clique para selecionar</p>
          <p className="text-xs text-gray-400">JPG, JPEG, PNG ou WEBP</p>
          <input
            ref={inputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => e.target.files && adicionarArquivos(e.target.files)}
          />
        </div>

        {fotos.length > 0 && (
          <ul className="space-y-2">
            {fotos.map((f, i) => (
              <li
                key={f.id}
                draggable
                onDragStart={() => setIndiceArrastado(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => onDropReorder(i)}
                className="flex items-center gap-3 rounded-xl border border-border-subtle p-2.5 bg-white"
              >
                <GripVertical size={16} className="text-gray-300 shrink-0 cursor-grab" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.preview} alt="" className="h-14 w-14 object-cover rounded-lg shrink-0" />
                <div className="flex-1 min-w-0 space-y-1">
                  <input
                    value={f.manual ? f.descricao : legendaDe(f.id)}
                    onChange={(e) => atualizarFoto(f.id, { descricao: e.target.value, manual: true })}
                    placeholder="Descrição da foto"
                    className="campo w-full text-sm"
                  />
                  <label className="flex items-center gap-1.5 text-xs text-gray-500">
                    <input
                      type="checkbox"
                      checked={f.isHidrometro}
                      onChange={(e) => atualizarFoto(f.id, { isHidrometro: e.target.checked })}
                    />
                    <Gauge size={13} /> Foto de hidrômetro
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => removerFoto(f.id)}
                  className="text-gray-400 hover:text-red-600 shrink-0"
                  aria-label="Remover"
                >
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {erro && (
        <div className="rounded-lg bg-red-50 border border-red-100 px-3 py-2 text-sm text-red-600 space-y-1">
          <p>{erro}</p>
          {duplicado && (
            <p>
              Relatório existente: nº {duplicado.numero}
              {duplicado.complemento ? ` ${duplicado.complemento}` : ""}.{" "}
              <a href={`/relatorios/${duplicado.relatorioId}`} className="underline font-medium">
                Abrir e adicionar fotos
              </a>
            </p>
          )}
        </div>
      )}
      {aviso && (
        <div className="rounded-lg bg-amber-50 border border-amber-100 px-3 py-2 text-sm text-amber-700">
          {aviso}
        </div>
      )}
      {sucesso && (
        <div className="rounded-lg bg-green-50 border border-green-100 px-3 py-2 text-sm text-green-700">
          {sucesso}
        </div>
      )}

      <button type="submit" disabled={pendente} className="botao-primario w-full sm:w-auto px-6 py-2.5">
        {pendente ? "Salvando…" : "Salvar relatório"}
      </button>
    </form>
  );
}
