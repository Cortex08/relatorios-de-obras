export interface Profile {
  id: string;
  nome: string;
  email: string;
  is_admin: boolean;
  created_at: string;
}

export interface Contrato {
  id: string;
  nome: string;
  codigo: string;
  logo_path: string | null;
  documento_referencia_path: string | null;
  created_at: string;
  created_by: string;
}

export interface Nucleo {
  id: string;
  contrato_id: string;
  nome: string;
  bairro: string | null;
  cidade: string | null;
  created_at: string;
  updated_at: string;
  created_by: string;
}

export interface Rua {
  id: string;
  nucleo_id: string;
  nome: string;
  created_at: string;
  created_by: string;
}

export interface TipoServico {
  id: string;
  nome: string;
  created_at: string;
  created_by: string;
}

export interface Relatorio {
  id: string;
  contrato_id: string;
  nucleo_id: string;
  rua_id: string;
  numero: string;
  complemento: string | null;
  tipo_servico_id: string;
  hidrometros: string[];
  data_inicio: string | null;
  data_fim: string | null;
  created_at: string;
  created_by: string;
  origem: "manual" | "lote" | "planilha";
}

export interface Foto {
  id: string;
  relatorio_id: string;
  storage_path: string;
  descricao: string | null;
  descricao_automatica: boolean;
  ordem: number;
  is_hidrometro: boolean;
  created_at: string;
}

export interface ModeloPdf {
  id: string;
  nome: string;
  contrato_id: string | null;
  tipo_servico_id: string | null;
  config: ModeloPdfConfig;
  logo_path: string | null;
  created_at: string;
  updated_at: string;
  created_by: string;
}

export interface ModeloPdfConfig {
  corTitulo: string;
  corLegenda: string;
  corTexto: string;
  tamanhoFonteTitulo: number;
  tamanhoFonteTexto: number;
  tamanhoFonteLegenda: number;
  fotosPorPagina: number;
  margemMm: number;
  espacamentoFotosMm: number;
  bordaFoto: boolean;
  corBordaFoto: string;
  capaSeparada: boolean;
  mostrarLogoTodasPaginas: boolean;
  mostrarPeriodo: boolean;
  rodape: string;
  tituloPrincipal: string;
}

export const MODELO_PDF_CONFIG_PADRAO: ModeloPdfConfig = {
  corTitulo: "#0A2463",
  corLegenda: "#0A2463",
  corTexto: "#000000",
  tamanhoFonteTitulo: 14,
  tamanhoFonteTexto: 12,
  tamanhoFonteLegenda: 12,
  fotosPorPagina: 2,
  margemMm: 15,
  espacamentoFotosMm: 6,
  bordaFoto: true,
  corBordaFoto: "#d1d5db",
  capaSeparada: false,
  mostrarLogoTodasPaginas: false,
  mostrarPeriodo: false,
  rodape: "",
  tituloPrincipal: "RELATÓRIO FOTOGRÁFICO",
};

/** Relatório com os cadastros relacionados já resolvidos, para exibição. */
export interface RelatorioDetalhado extends Relatorio {
  contrato: Pick<Contrato, "id" | "nome" | "codigo">;
  nucleo: Pick<Nucleo, "id" | "nome">;
  rua: Pick<Rua, "id" | "nome">;
  tipo_servico: Pick<TipoServico, "id" | "nome">;
  fotos: Foto[];
}
