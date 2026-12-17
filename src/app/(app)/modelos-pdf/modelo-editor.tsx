"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import type { ModeloPdfConfig } from "@/types/db";
import { salvarModelo, excluirModelo, regenerarDocumentosDoModelo } from "@/app/actions/modelos";
import type { Contrato, TipoServico } from "@/types/db";

const PreviewPdf = dynamic(() => import("./preview-pdf"), {
  ssr: false,
  loading: () => <div className="flex items-center justify-center h-full text-sm text-gray-400">Carregando prévia...</div>,
});

export interface ModeloParaEditar {
  id: string | null;
  nome: string;
  contrato_id: string | null;
  tipo_servico_id: string | null;
  config: ModeloPdfConfig;
  logoUrl: string | null;
}

export function ModeloEditor({
  modelo,
  contratos,
  tipos,
  onFechar,
}: {
  modelo: ModeloParaEditar;
  contratos: Contrato[];
  tipos: TipoServico[];
  onFechar: () => void;
}) {
  const [nome, setNome] = useState(modelo.nome);
  const [contratoId, setContratoId] = useState(modelo.contrato_id ?? "");
  const [tipoServicoId, setTipoServicoId] = useState(modelo.tipo_servico_id ?? "");
  const [config, setConfig] = useState<ModeloPdfConfig>(modelo.config);
  const [logoDataUri, setLogoDataUri] = useState<string | null>(modelo.logoUrl);
  const [logoArquivo, setLogoArquivo] = useState<File | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [regenerando, setRegenerando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  function atualizarConfig<K extends keyof ModeloPdfConfig>(chave: K, valor: ModeloPdfConfig[K]) {
    setConfig((c) => ({ ...c, [chave]: valor }));
  }

  function escolherLogo(file: File | null) {
    setLogoArquivo(file);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setLogoDataUri(reader.result as string);
    reader.readAsDataURL(file);
  }

  const escopoLabel = useMemo(() => {
    if (!contratoId) return "Padrão geral (todos os contratos sem modelo específico)";
    if (!tipoServicoId) {
      const c = contratos.find((c) => c.id === contratoId);
      return `Padrão do contrato "${c?.nome ?? ""}" (todos os tipos de serviço sem modelo específico)`;
    }
    const c = contratos.find((c) => c.id === contratoId);
    const t = tipos.find((t) => t.id === tipoServicoId);
    return `Específico: contrato "${c?.nome ?? ""}" + tipo de serviço "${t?.nome ?? ""}"`;
  }, [contratoId, tipoServicoId, contratos, tipos]);

  async function salvar() {
    setErro(null);
    setMensagem(null);
    if (!nome.trim()) {
      setErro("Dê um nome ao modelo.");
      return;
    }
    setSalvando(true);
    const fd = new FormData();
    if (modelo.id) fd.set("id", modelo.id);
    fd.set("nome", nome);
    fd.set("contrato_id", contratoId);
    fd.set("tipo_servico_id", tipoServicoId);
    Object.entries(config).forEach(([k, v]) => fd.set(k, String(v)));
    if (logoArquivo) fd.set("logo", logoArquivo);

    const resultado = await salvarModelo(fd);
    setSalvando(false);
    if (!resultado.ok) {
      setErro(resultado.erro ?? "Erro ao salvar.");
      return;
    }
    setMensagem("Modelo salvo com sucesso.");
    onFechar();
  }

  async function excluir() {
    if (!modelo.id) return;
    if (!confirm("Excluir este modelo de PDF? Relatórios que o usavam passarão a usar o próximo da cadeia de fallback.")) return;
    const resultado = await excluirModelo(modelo.id);
    if (!resultado.ok) {
      setErro(resultado.erro ?? "Erro ao excluir.");
      return;
    }
    onFechar();
  }

  async function regenerar() {
    if (!modelo.id) return;
    setRegenerando(true);
    setMensagem(null);
    const resultado = await regenerarDocumentosDoModelo(modelo.id);
    setRegenerando(false);
    if (!resultado.ok) {
      setErro(resultado.erro ?? "Erro ao regenerar.");
      return;
    }
    setMensagem(
      `${resultado.total} documento(s) regenerado(s)${resultado.falhas ? `, ${resultado.falhas} com falha` : ""}.` +
        (resultado.restantes ? ` Ainda restam ${resultado.restantes}; rode de novo para continuar.` : "")
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-white border border-border-subtle rounded-xl p-5 space-y-4 h-fit">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-brand-dark">{modelo.id ? "Editar modelo" : "Novo modelo"}</h2>
          <button className="text-sm text-gray-400 hover:text-gray-600" onClick={onFechar}>
            Fechar
          </button>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Nome do modelo</label>
          <input className="campo w-full" value={nome} onChange={(e) => setNome(e.target.value)} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Contrato (vazio = padrão geral)</label>
            <select
              className="campo w-full"
              value={contratoId}
              onChange={(e) => {
                setContratoId(e.target.value);
                setTipoServicoId("");
              }}
            >
              <option value="">— Padrão geral —</option>
              {contratos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Tipo de serviço (vazio = padrão do contrato)</label>
            <select
              className="campo w-full"
              value={tipoServicoId}
              onChange={(e) => setTipoServicoId(e.target.value)}
              disabled={!contratoId}
            >
              <option value="">— Padrão do contrato —</option>
              {tipos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="text-xs text-gray-500 bg-gray-50 border border-border-subtle rounded-lg p-2">{escopoLabel}</p>

        <hr className="border-border-subtle" />

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Título principal</label>
          <input
            className="campo w-full"
            value={config.tituloPrincipal}
            onChange={(e) => atualizarConfig("tituloPrincipal", e.target.value)}
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <CampoCor label="Cor do título" valor={config.corTitulo} onChange={(v) => atualizarConfig("corTitulo", v)} />
          <CampoCor label="Cor da legenda" valor={config.corLegenda} onChange={(v) => atualizarConfig("corLegenda", v)} />
          <CampoCor label="Cor do texto" valor={config.corTexto} onChange={(v) => atualizarConfig("corTexto", v)} />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <CampoNumero
            label="Tam. fonte título"
            valor={config.tamanhoFonteTitulo}
            onChange={(v) => atualizarConfig("tamanhoFonteTitulo", v)}
          />
          <CampoNumero
            label="Tam. fonte texto"
            valor={config.tamanhoFonteTexto}
            onChange={(v) => atualizarConfig("tamanhoFonteTexto", v)}
          />
          <CampoNumero
            label="Tam. fonte legenda"
            valor={config.tamanhoFonteLegenda}
            onChange={(v) => atualizarConfig("tamanhoFonteLegenda", v)}
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Fotos por linha</label>
            <select
              className="campo w-full"
              value={config.fotosPorPagina}
              onChange={(e) => atualizarConfig("fotosPorPagina", Number(e.target.value))}
            >
              <option value={1}>1</option>
              <option value={2}>2</option>
            </select>
          </div>
          <CampoNumero label="Margem (mm)" valor={config.margemMm} onChange={(v) => atualizarConfig("margemMm", v)} />
          <CampoNumero
            label="Espaç. fotos (mm)"
            valor={config.espacamentoFotosMm}
            onChange={(v) => atualizarConfig("espacamentoFotosMm", v)}
          />
        </div>

        <div className="grid grid-cols-2 gap-3 items-end">
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={config.bordaFoto} onChange={(e) => atualizarConfig("bordaFoto", e.target.checked)} />
            Borda nas fotos
          </label>
          <CampoCor label="Cor da borda" valor={config.corBordaFoto} onChange={(v) => atualizarConfig("corBordaFoto", v)} />
        </div>

        <div className="grid grid-cols-1 gap-2">
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={config.capaSeparada} onChange={(e) => atualizarConfig("capaSeparada", e.target.checked)} />
            Capa separada (logo + endereço em página própria)
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={config.mostrarLogoTodasPaginas}
              onChange={(e) => atualizarConfig("mostrarLogoTodasPaginas", e.target.checked)}
            />
            Mostrar logo em todas as páginas (em vez de só uma vez)
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={config.mostrarPeriodo} onChange={(e) => atualizarConfig("mostrarPeriodo", e.target.checked)} />
            Mostrar período (data início/fim)
          </label>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Rodapé (opcional)</label>
          <input className="campo w-full" value={config.rodape} onChange={(e) => atualizarConfig("rodape", e.target.value)} />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Logo (opcional)</label>
          <input type="file" accept="image/*" className="text-sm" onChange={(e) => escolherLogo(e.target.files?.[0] ?? null)} />
        </div>

        {erro && <p className="text-sm text-red-600">{erro}</p>}
        {mensagem && <p className="text-sm text-green-700">{mensagem}</p>}

        <div className="flex items-center gap-2 pt-2">
          <button className="botao-primario" onClick={salvar} disabled={salvando}>
            {salvando ? "Salvando..." : "Salvar modelo"}
          </button>
          {modelo.id && (
            <>
              <button className="botao-secundario" onClick={regenerar} disabled={regenerando}>
                {regenerando ? "Regenerando..." : "Regenerar documentos existentes"}
              </button>
              <button className="text-sm text-red-600 hover:underline ml-auto" onClick={excluir}>
                Excluir
              </button>
            </>
          )}
        </div>
      </div>

      <div className="bg-white border border-border-subtle rounded-xl overflow-hidden h-[80vh] lg:h-auto lg:sticky lg:top-4">
        <PreviewPdf config={config} logoDataUri={logoDataUri} />
      </div>
    </div>
  );
}

function CampoCor({ label, valor, onChange }: { label: string; valor: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
      <div className="flex items-center gap-2">
        <input type="color" value={valor} onChange={(e) => onChange(e.target.value)} className="h-8 w-10 rounded border border-border-subtle" />
        <input className="campo flex-1 text-xs" value={valor} onChange={(e) => onChange(e.target.value)} />
      </div>
    </div>
  );
}

function CampoNumero({ label, valor, onChange }: { label: string; valor: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
      <input
        type="number"
        className="campo w-full"
        value={valor}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
      />
    </div>
  );
}
