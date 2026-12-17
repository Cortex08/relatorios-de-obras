/**
 * Extrai rua, número, complemento(s) e hidrômetro(s) a partir do nome de uma pasta
 * (ou de uma célula de planilha), conforme as regras da seção 11 do spec:
 *
 *  - "RUA TESTE 11 A Y25LM0313920"              -> rua, numero=11, complemento=A, hidrometro=[Y25LM0313920]
 *  - "RUA VITORIA 25 C1 Y25LM0313892 C2 Y25LM0313897"
 *      -> rua, numero=25, complemento="C/1 C/2", hidrometros=[Y25LM0313892, Y25LM0313897]
 *      (associação complemento->hidrômetro preservada em `grupos`)
 *  - "TRAVESSA NESTOR 24"                        -> sem complemento/hidrômetro
 *
 * Números com zero à esquerda (ex: "07") são preservados como string.
 */

export interface GrupoComplemento {
  complemento: string | null; // ex: "C/1", ou null se não numerado / sem associação
  hidrometros: string[];
}

export interface EnderecoParseado {
  pastaOriginal: string;
  rua: string | null;
  numero: string | null;
  complemento: string | null; // apresentação normalizada, ex: "C/1 C/2" ou "A"
  hidrometros: string[];
  grupos: GrupoComplemento[]; // associação preservada quando identificável
  ambiguo: boolean;
  motivoAmbiguidade?: string;
}

const COMPLEMENTO_NUMERADO = /^C\/?([1-8])$/i;

function pareceHidrometro(token: string): boolean {
  if (token.length < 7) return false;
  if (!/^[A-Z0-9]+$/i.test(token)) return false;
  if (COMPLEMENTO_NUMERADO.test(token)) return false;
  const temLetra = /[A-Za-z]/.test(token);
  const temDigito = /\d/.test(token);
  return temLetra && temDigito;
}

function ehNumeroImovel(token: string): boolean {
  // número do imóvel: só dígitos (preserva zero à esquerda como string)
  return /^\d+$/.test(token);
}

export function parseEndereco(pastaOriginal: string): EnderecoParseado {
  const nomeLimpo = pastaOriginal.trim().replace(/\s+/g, " ");
  const tokens = nomeLimpo.split(" ").filter(Boolean);

  // 1) localizar o primeiro token puramente numérico -> número do imóvel
  const idxNumero = tokens.findIndex(ehNumeroImovel);

  if (idxNumero === -1) {
    return {
      pastaOriginal,
      rua: nomeLimpo || null,
      numero: null,
      complemento: null,
      hidrometros: [],
      grupos: [],
      ambiguo: true,
      motivoAmbiguidade: "Não foi encontrado um número de imóvel no nome da pasta.",
    };
  }

  const rua = tokens.slice(0, idxNumero).join(" ").toUpperCase();
  const numero = tokens[idxNumero];
  const resto = tokens.slice(idxNumero + 1);

  if (!rua) {
    return {
      pastaOriginal,
      rua: null,
      numero,
      complemento: null,
      hidrometros: [],
      grupos: [],
      ambiguo: true,
      motivoAmbiguidade: "Não foi possível identificar o nome da rua antes do número.",
    };
  }

  // 2) percorrer o restante formando grupos complemento-numerado -> hidrômetro(s)
  const grupos: GrupoComplemento[] = [];
  const complementosSimples: string[] = [];
  let grupoAtual: GrupoComplemento | null = null;

  for (const tokenOriginal of resto) {
    const token = tokenOriginal.toUpperCase();
    const matchComplementoNumerado = token.match(COMPLEMENTO_NUMERADO);

    if (matchComplementoNumerado) {
      if (grupoAtual) grupos.push(grupoAtual);
      grupoAtual = { complemento: `C/${matchComplementoNumerado[1]}`, hidrometros: [] };
      continue;
    }

    if (pareceHidrometro(token)) {
      if (!grupoAtual) grupoAtual = { complemento: null, hidrometros: [] };
      grupoAtual.hidrometros.push(token);
      continue;
    }

    // token que não é complemento numerado nem hidrômetro: complemento simples (ex: "A", "FUNDOS")
    complementosSimples.push(token);
  }
  if (grupoAtual) grupos.push(grupoAtual);

  const hidrometros = grupos.flatMap((g) => g.hidrometros);

  let complemento: string | null = null;
  const temComplementoNumerado = grupos.some((g) => g.complemento !== null);
  if (temComplementoNumerado) {
    complemento = grupos
      .map((g) => g.complemento)
      .filter((c): c is string => c !== null)
      .join(" ");
    if (complementosSimples.length > 0) {
      complemento = [complemento, complementosSimples.join(" ")].filter(Boolean).join(" ");
    }
  } else if (complementosSimples.length > 0) {
    complemento = complementosSimples.join(" ");
  }

  // ambiguidade: mais de um hidrômetro sem nenhum complemento numerado para associá-los,
  // ou complemento numerado sem nenhum hidrômetro em nenhum grupo quando há mais de um grupo
  let ambiguo = false;
  let motivoAmbiguidade: string | undefined;
  if (!temComplementoNumerado && hidrometros.length > 1) {
    ambiguo = true;
    motivoAmbiguidade = "Mais de um hidrômetro encontrado sem complementos numerados para associar.";
  }

  return {
    pastaOriginal,
    rua,
    numero,
    complemento,
    hidrometros,
    grupos,
    ambiguo,
    motivoAmbiguidade,
  };
}
