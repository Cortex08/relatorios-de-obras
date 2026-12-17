/**
 * Regras de legenda automática e ordenação de fotos (seção 9 do spec).
 *
 *  - 1 foto comum: ANTES
 *  - 2 fotos comuns: ANTES, DEPOIS
 *  - 3 fotos comuns: ANTES, DURANTE, DEPOIS
 *  - >3 fotos comuns: primeira ANTES, intermediárias DURANTE, última DEPOIS
 *  - Fotos de hidrômetro sempre por último, em qualquer ordem de envio.
 *  - Nunca sobrescreve descrição editada manualmente pelo usuário
 *    (controlado por `descricaoAutomatica`).
 *
 * Essa mesma função deve ser usada em: criação individual, upload em lote,
 * importação de planilha, edição, adição rápida e geração de PDF/Word —
 * para garantir que a regra seja idêntica em todos os fluxos.
 */

export interface FotoParaOrdenar {
  id: string;
  descricao: string | null;
  descricaoAutomatica: boolean; // true = legenda pode ser recalculada; false = usuário editou
  isHidrometro: boolean;
}

export interface FotoOrdenada extends FotoParaOrdenar {
  ordem: number;
  descricaoCalculada: string | null;
}

function legendaPorPosicao(posicao: number, total: number): string {
  if (total === 1) return "ANTES";
  if (total === 2) return posicao === 0 ? "ANTES" : "DEPOIS";
  if (posicao === 0) return "ANTES";
  if (posicao === total - 1) return "DEPOIS";
  return "DURANTE";
}

export function calcularOrdemELegendas(fotos: FotoParaOrdenar[]): FotoOrdenada[] {
  const comuns = fotos.filter((f) => !f.isHidrometro);
  const hidrometro = fotos.filter((f) => f.isHidrometro);

  const comunsOrdenadas: FotoOrdenada[] = comuns.map((f, i) => ({
    ...f,
    ordem: i,
    descricaoCalculada: f.descricaoAutomatica
      ? legendaPorPosicao(i, comuns.length)
      : f.descricao,
  }));

  const hidrometroOrdenadas: FotoOrdenada[] = hidrometro.map((f, i) => ({
    ...f,
    ordem: comuns.length + i,
    descricaoCalculada: f.descricaoAutomatica
      ? comuns.length === 0 && hidrometro.length === 1
        ? "HIDRÔMETRO"
        : `HIDRÔMETRO ${i + 1}`
      : f.descricao,
  }));

  return [...comunsOrdenadas, ...hidrometroOrdenadas];
}

/** Gera o texto final "FOTO N: DESCRIÇÃO" usado no PDF/Word, com numeração contínua. */
export function formatarLegendaExibicao(foto: FotoOrdenada, numeroExibicao: number): string {
  return `FOTO ${numeroExibicao}: ${foto.descricaoCalculada ?? ""}`.trim();
}
