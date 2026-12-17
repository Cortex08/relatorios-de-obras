"use server";

import ExcelJS from "exceljs";
import { createClient } from "@/lib/supabase/server";
import { criarRelatorioLoteItem, type ResultadoItemLote } from "./lote";

export interface LinhaResultado {
  linha: number;
  endereco: string;
  resultado: ResultadoItemLote;
}

export interface ResultadoImportacaoPlanilha {
  ok: boolean;
  erro?: string;
  linhas?: LinhaResultado[];
  limitado?: boolean;
}

const LIMITE_LINHAS = 300;

const EXTENSAO_POR_MIME: Record<string, string> = {
  png: "png",
  jpeg: "jpeg",
  jpg: "jpeg",
  gif: "gif",
  webp: "webp",
};

function normalizarCabecalho(valor: unknown): string {
  return String(valor ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function celulaTexto(valor: ExcelJS.CellValue): string {
  if (valor == null) return "";
  if (valor instanceof Date) {
    return valor.toISOString().slice(0, 10);
  }
  if (typeof valor === "object") {
    const obj = valor as unknown as Record<string, unknown>;
    if ("text" in obj) return String(obj.text ?? "");
    if ("result" in obj) return String(obj.result ?? "");
  }
  return String(valor);
}

function celulaData(valor: ExcelJS.CellValue): string {
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  const texto = celulaTexto(valor).trim();
  if (!texto) return "";
  // aceita dd/mm/aaaa além de iso
  const matchBr = texto.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (matchBr) {
    const [, d, m, a] = matchBr;
    return `${a}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return texto;
}

export async function importarPlanilha(formData: FormData): Promise<ResultadoImportacaoPlanilha> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, erro: "Sessão não encontrada. Entre novamente." };

  const contrato_id = String(formData.get("contrato_id") ?? "");
  const nucleo_id = String(formData.get("nucleo_id") ?? "");
  const tipo_servico_id_padrao = String(formData.get("tipo_servico_id") ?? "");
  const data_inicio_padrao = String(formData.get("data_inicio") ?? "") || "";
  const data_fim_padrao = String(formData.get("data_fim") ?? "") || "";
  const arquivo = formData.get("arquivo");

  if (!contrato_id || !nucleo_id || !tipo_servico_id_padrao) {
    return { ok: false, erro: "Selecione contrato, núcleo e tipo de serviço padrão." };
  }
  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { ok: false, erro: "Envie um arquivo .xlsx." };
  }

  let workbook: ExcelJS.Workbook;
  try {
    const buffer = Buffer.from(await arquivo.arrayBuffer());
    workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    return { ok: false, erro: "Não foi possível ler o arquivo. Verifique se é um .xlsx válido." };
  }

  const planilha = workbook.worksheets[0];
  if (!planilha) return { ok: false, erro: "A planilha não tem nenhuma aba." };

  // mapeia cabeçalhos (linha 1) -> número da coluna
  const colunas = new Map<string, number>();
  planilha.getRow(1).eachCell((cell, colNumber) => {
    const nome = normalizarCabecalho(cell.value);
    if (nome) colunas.set(nome, colNumber);
  });

  const colRua = colunas.get("rua");
  const colNumero = colunas.get("numero") ?? colunas.get("número");
  const colComplemento = colunas.get("complemento");
  const colHidrometros =
    colunas.get("hidrometros") ?? colunas.get("hidrômetros") ?? colunas.get("hidrometro") ?? colunas.get("hidrômetro");
  const colTipoServico = colunas.get("tipo de servico") ?? colunas.get("tipo de serviço") ?? colunas.get("tipo_servico");
  const colDataInicio = colunas.get("data inicio") ?? colunas.get("data início") ?? colunas.get("data_inicio");
  const colDataFim = colunas.get("data fim") ?? colunas.get("data_fim");

  if (!colRua || !colNumero) {
    return {
      ok: false,
      erro:
        'A planilha precisa ter as colunas "Rua" e "Número" na primeira linha (cabeçalho). Colunas opcionais: Complemento, Hidrômetros, Tipo de Serviço, Data Início, Data Fim.',
    };
  }

  // agrupa imagens embutidas por linha (âncora superior da imagem = linha de dados correspondente)
  const imagensPorLinha = new Map<number, { buffer: Buffer; extensao: string }[]>();
  for (const img of planilha.getImages()) {
    const linha = Math.floor(img.range.tl.row) + 1;
    const media = workbook.model.media[Number(img.imageId)] as unknown as
      | { buffer?: Buffer; extension?: string }
      | undefined;
    if (!media?.buffer) continue;
    const extensao = EXTENSAO_POR_MIME[media.extension ?? "png"] ?? "png";
    if (!imagensPorLinha.has(linha)) imagensPorLinha.set(linha, []);
    imagensPorLinha.get(linha)!.push({ buffer: Buffer.from(media.buffer as unknown as Uint8Array), extensao });
  }

  // resolve tipos de serviço por nome, para suportar override por linha
  const { data: tiposServico } = await supabase.from("tipos_servico").select("id, nome");
  const tipoIdPorNome = new Map((tiposServico ?? []).map((t) => [t.nome.trim().toLowerCase(), t.id as string]));

  const linhasResultado: LinhaResultado[] = [];
  const totalLinhas = planilha.rowCount;
  const ultimaLinha = Math.min(totalLinhas, LIMITE_LINHAS + 1);

  for (let numeroLinha = 2; numeroLinha <= ultimaLinha; numeroLinha++) {
    const row = planilha.getRow(numeroLinha);
    const rua = celulaTexto(row.getCell(colRua).value).trim();
    const numero = celulaTexto(row.getCell(colNumero).value).trim();
    if (!rua && !numero) continue; // linha vazia

    const complemento = colComplemento ? celulaTexto(row.getCell(colComplemento).value).trim() : "";
    const hidrometros = colHidrometros ? celulaTexto(row.getCell(colHidrometros).value).trim() : "";
    const tipoNomeLinha = colTipoServico ? celulaTexto(row.getCell(colTipoServico).value).trim() : "";
    const tipoServicoId = tipoNomeLinha
      ? tipoIdPorNome.get(tipoNomeLinha.toLowerCase()) ?? tipo_servico_id_padrao
      : tipo_servico_id_padrao;
    const dataInicio = colDataInicio ? celulaData(row.getCell(colDataInicio).value) : "";
    const dataFim = colDataFim ? celulaData(row.getCell(colDataFim).value) : "";

    const endereco = `${rua} ${numero}${complemento ? " " + complemento : ""}`.trim();

    if (!rua || !numero) {
      linhasResultado.push({
        linha: numeroLinha,
        endereco: endereco || `(linha ${numeroLinha})`,
        resultado: { ok: false, status: "erro", erro: "Rua e/ou número vazios nesta linha." },
      });
      continue;
    }

    const imagens = imagensPorLinha.get(numeroLinha) ?? [];
    const fd = new FormData();
    fd.set("contrato_id", contrato_id);
    fd.set("nucleo_id", nucleo_id);
    fd.set("rua_nome", rua);
    fd.set("numero", numero);
    fd.set("complemento", complemento);
    fd.set("tipo_servico_id", tipoServicoId);
    fd.set("hidrometros", hidrometros);
    fd.set("data_inicio", dataInicio || data_inicio_padrao);
    fd.set("data_fim", dataFim || data_fim_padrao);
    fd.set("origem", "planilha");
    fd.set("quantidade_fotos", String(imagens.length));
    imagens.forEach((img, i) => {
      const arquivoImg = new File([new Uint8Array(img.buffer)], `linha-${numeroLinha}-${i}.${img.extensao}`, {
        type: `image/${img.extensao}`,
      });
      fd.set(`foto_${i}`, arquivoImg);
    });

    const resultado = await criarRelatorioLoteItem(fd);
    linhasResultado.push({ linha: numeroLinha, endereco, resultado });
  }

  return {
    ok: true,
    linhas: linhasResultado,
    limitado: totalLinhas > LIMITE_LINHAS,
  };
}
