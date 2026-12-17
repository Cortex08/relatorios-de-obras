"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { parseEndereco } from "@/lib/parsing/endereco";
import { criarRelatorioLoteItem } from "@/app/actions/lote";
import { reconhecerEnderecoPorFoto } from "@/app/actions/ia";
import type { Contrato, Nucleo, TipoServico } from "@/types/db";

const EXT_IMAGEM = /\.(jpe?g|png|webp)$/i;

interface ItemLote {
  key: string;
  pastaOriginal: string;
  rua: string;
  numero: string;
  complemento: string;
  hidrometros: string;
  arquivos: File[];
  ambiguo: boolean;
  motivoAmbiguidade?: string;
  status: "pendente" | "enviando" | "criado" | "duplicado" | "erro";
  mensagem?: string;
  relatorioId?: string;
  iaCarregando?: boolean;
  iaObservacao?: string;
}

// permite o atributo não padronizado webkitdirectory no input de pasta
type InputPastaProps = React.DetailedHTMLProps<React.InputHTMLAttributes<HTMLInputElement>, HTMLInputElement> & {
  webkitdirectory?: string;
  directory?: string;
};

export function UploadLoteClient({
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
  const [items, setItems] = useState<ItemLote[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [erroGeral, setErroGeral] = useState<string | null>(null);

  const nucleosDoContrato = useMemo(
    () => nucleos.filter((n) => n.contrato_id === contratoId),
    [nucleos, contratoId]
  );

  function handlePastas(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivos = Array.from(e.target.files ?? []);
    const grupos = new Map<string, File[]>();

    for (const arquivo of arquivos) {
      const caminho = (arquivo as File & { webkitRelativePath?: string }).webkitRelativePath || arquivo.name;
      const partes = caminho.split("/");
      if (partes.length < 3) continue; // arquivo direto na raiz da pasta-mãe, sem subpasta: ignora
      const subpasta = partes[1];
      if (!EXT_IMAGEM.test(arquivo.name)) continue; // ignora arquivos de sistema (ex: .DS_Store)

      if (!grupos.has(subpasta)) grupos.set(subpasta, []);
      grupos.get(subpasta)!.push(arquivo);
    }

    const novosItens: ItemLote[] = [...grupos.entries()].map(([subpasta, arquivosDaPasta]) => {
      const parsed = parseEndereco(subpasta);
      return {
        key: subpasta,
        pastaOriginal: subpasta,
        rua: parsed.rua ?? "",
        numero: parsed.numero ?? "",
        complemento: parsed.complemento ?? "",
        hidrometros: parsed.hidrometros.join(", "),
        arquivos: arquivosDaPasta,
        ambiguo: parsed.ambiguo,
        motivoAmbiguidade: parsed.motivoAmbiguidade,
        status: "pendente",
      };
    });

    novosItens.sort((a, b) => a.pastaOriginal.localeCompare(b.pastaOriginal, "pt-BR"));
    setItems(novosItens);
    setErroGeral(null);
  }

  function atualizarItem(key: string, patch: Partial<ItemLote>) {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  }

  async function detectarPorIa(item: ItemLote) {
    if (item.arquivos.length === 0) return;
    atualizarItem(item.key, { iaCarregando: true, iaObservacao: undefined });
    const fd = new FormData();
    fd.set("foto", item.arquivos[0]);
    const resultado = await reconhecerEnderecoPorFoto(fd);
    if (!resultado.ok) {
      atualizarItem(item.key, { iaCarregando: false, iaObservacao: resultado.erro });
      return;
    }
    atualizarItem(item.key, {
      iaCarregando: false,
      rua: !item.rua.trim() && resultado.rua ? resultado.rua : item.rua,
      numero: !item.numero.trim() && resultado.numero ? resultado.numero : item.numero,
      iaObservacao: `IA (confiança ${resultado.confianca}): rua "${resultado.rua ?? "?"}", número "${resultado.numero ?? "?"}". ${resultado.observacao ?? ""}`,
    });
  }

  async function enviarLote() {
    setErroGeral(null);
    if (!contratoId || !nucleoId || !tipoServicoId) {
      setErroGeral("Selecione contrato, núcleo e tipo de serviço antes de enviar.");
      return;
    }
    const pendentes = items.filter((it) => it.status === "pendente" || it.status === "erro");
    if (pendentes.length === 0) return;

    setEnviando(true);
    for (const item of pendentes) {
      if (!item.rua.trim() || !item.numero.trim()) {
        atualizarItem(item.key, {
          status: "erro",
          mensagem: "Preencha rua e número antes de enviar (não foi possível detectar automaticamente).",
        });
        continue;
      }

      atualizarItem(item.key, { status: "enviando" });

      const fd = new FormData();
      fd.set("contrato_id", contratoId);
      fd.set("nucleo_id", nucleoId);
      fd.set("rua_nome", item.rua.trim());
      fd.set("numero", item.numero.trim());
      fd.set("complemento", item.complemento.trim());
      fd.set("tipo_servico_id", tipoServicoId);
      fd.set("hidrometros", item.hidrometros);
      fd.set("data_inicio", dataInicio);
      fd.set("data_fim", dataFim);
      fd.set("origem", "lote");
      fd.set("quantidade_fotos", String(item.arquivos.length));
      item.arquivos.forEach((arquivo, i) => fd.set(`foto_${i}`, arquivo));

      try {
        const resultado = await criarRelatorioLoteItem(fd);
        if (resultado.status === "criado") {
          atualizarItem(item.key, { status: "criado", mensagem: resultado.erro, relatorioId: resultado.relatorioId });
        } else if (resultado.status === "duplicado") {
          atualizarItem(item.key, {
            status: "duplicado",
            mensagem: resultado.erro,
            relatorioId: resultado.duplicadoDe?.relatorioId,
          });
        } else {
          atualizarItem(item.key, { status: "erro", mensagem: resultado.erro });
        }
      } catch (e) {
        atualizarItem(item.key, { status: "erro", mensagem: e instanceof Error ? e.message : "Erro desconhecido." });
      }
    }
    setEnviando(false);
  }

  const resumo = useMemo(() => {
    const criados = items.filter((i) => i.status === "criado").length;
    const duplicados = items.filter((i) => i.status === "duplicado").length;
    const erros = items.filter((i) => i.status === "erro").length;
    return { criados, duplicados, erros };
  }, [items]);

  const pastaInputProps: InputPastaProps = {
    type: "file",
    webkitdirectory: "true",
    directory: "true",
    multiple: true,
    onChange: handlePastas,
    className: "text-sm",
  };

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
            <select
              className="campo w-full"
              value={nucleoId}
              onChange={(e) => setNucleoId(e.target.value)}
              disabled={!contratoId}
            >
              <option value="">Selecione</option>
              {nucleosDoContrato.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Tipo de serviço</label>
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
              <label className="block text-xs font-medium text-gray-600 mb-1">Início</label>
              <input type="date" className="campo w-full" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Fim</label>
              <input type="date" className="campo w-full" value={dataFim} onChange={(e) => setDataFim(e.target.value)} />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Pasta-mãe (com subpastas por endereço)</label>
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          <input {...(pastaInputProps as any)} />
          <p className="text-xs text-gray-400 mt-1">
            Seu navegador vai pedir para escolher uma pasta. Cada subpasta direta dela vira um relatório.
          </p>
        </div>

        {erroGeral && <p className="text-sm text-red-600">{erroGeral}</p>}
      </div>

      {items.length > 0 && (
        <div className="bg-white border border-border-subtle rounded-xl overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-border-subtle">
            <div className="text-sm text-gray-600">
              {items.length} pasta(s) detectada(s)
              {(resumo.criados > 0 || resumo.duplicados > 0 || resumo.erros > 0) && (
                <span className="ml-2">
                  — <span className="text-green-700">{resumo.criados} criado(s)</span>,{" "}
                  <span className="text-amber-700">{resumo.duplicados} duplicado(s)</span>,{" "}
                  <span className="text-red-700">{resumo.erros} com erro</span>
                </span>
              )}
            </div>
            <button className="botao-primario" onClick={enviarLote} disabled={enviando}>
              {enviando ? "Enviando..." : "Enviar lote"}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                <tr>
                  <th className="text-left p-3">Pasta original</th>
                  <th className="text-left p-3">Rua</th>
                  <th className="text-left p-3">Número</th>
                  <th className="text-left p-3">Complemento</th>
                  <th className="text-left p-3">Hidrômetro(s)</th>
                  <th className="text-left p-3">Fotos</th>
                  <th className="text-left p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.key} className="border-t border-border-subtle align-top">
                    <td className="p-3 text-gray-700">
                      {item.pastaOriginal}
                      {item.ambiguo && item.status === "pendente" && (
                        <div className="text-xs text-amber-600 mt-1">⚠ {item.motivoAmbiguidade}</div>
                      )}
                      {item.status === "pendente" && (
                        <button
                          type="button"
                          className="text-xs text-brand underline mt-1 block"
                          onClick={() => detectarPorIa(item)}
                          disabled={item.iaCarregando}
                        >
                          {item.iaCarregando ? "Analisando..." : "Detectar por IA"}
                        </button>
                      )}
                      {item.iaObservacao && <div className="text-xs text-gray-400 mt-1 max-w-[220px]">{item.iaObservacao}</div>}
                    </td>
                    <td className="p-3">
                      <input
                        className="campo w-36"
                        value={item.rua}
                        disabled={item.status === "criado" || item.status === "enviando"}
                        onChange={(e) => atualizarItem(item.key, { rua: e.target.value })}
                      />
                    </td>
                    <td className="p-3">
                      <input
                        className="campo w-20"
                        value={item.numero}
                        disabled={item.status === "criado" || item.status === "enviando"}
                        onChange={(e) => atualizarItem(item.key, { numero: e.target.value })}
                      />
                    </td>
                    <td className="p-3">
                      <input
                        className="campo w-24"
                        value={item.complemento}
                        disabled={item.status === "criado" || item.status === "enviando"}
                        onChange={(e) => atualizarItem(item.key, { complemento: e.target.value })}
                      />
                    </td>
                    <td className="p-3">
                      <input
                        className="campo w-40"
                        value={item.hidrometros}
                        disabled={item.status === "criado" || item.status === "enviando"}
                        onChange={(e) => atualizarItem(item.key, { hidrometros: e.target.value })}
                      />
                    </td>
                    <td className="p-3 text-gray-500">{item.arquivos.length}</td>
                    <td className="p-3">
                      <StatusBadge item={item} />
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

function StatusBadge({ item }: { item: ItemLote }) {
  const estilos: Record<ItemLote["status"], string> = {
    pendente: "bg-gray-100 text-gray-600",
    enviando: "bg-blue-100 text-blue-700",
    criado: "bg-green-100 text-green-700",
    duplicado: "bg-amber-100 text-amber-700",
    erro: "bg-red-100 text-red-700",
  };
  const rotulos: Record<ItemLote["status"], string> = {
    pendente: "Pendente",
    enviando: "Enviando...",
    criado: "Criado",
    duplicado: "Duplicado",
    erro: "Erro",
  };
  return (
    <div>
      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${estilos[item.status]}`}>
        {rotulos[item.status]}
      </span>
      {item.mensagem && <div className="text-xs text-gray-500 mt-1 max-w-xs">{item.mensagem}</div>}
      {item.relatorioId && (
        <Link href={`/relatorios/${item.relatorioId}`} className="text-xs text-brand hover:underline block mt-1">
          Ver relatório
        </Link>
      )}
    </div>
  );
}
