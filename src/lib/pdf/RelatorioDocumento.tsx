import { Document, Page, View, Text, Image, StyleSheet } from "@react-pdf/renderer";
import type { ModeloPdfConfig } from "@/types/db";

export interface FotoParaPdf {
  dataUri: string;
  legenda: string;
}

export interface DadosRelatorioPdf {
  rua: string;
  numero: string;
  complemento: string | null;
  nucleo: string;
  cidade: string | null;
  bairro: string | null;
  tipoServico: string;
  hidrometros: string[];
  dataInicio: string | null;
  dataFim: string | null;
  logoDataUri: string | null;
  fotos: FotoParaPdf[];
}

function mmToPt(mm: number) {
  return mm * 2.8346;
}

export function RelatorioDocumento({ dados, config }: { dados: DadosRelatorioPdf; config: ModeloPdfConfig }) {
  const margem = mmToPt(config.margemMm);

  const styles = StyleSheet.create({
    page: {
      padding: margem,
      fontSize: config.tamanhoFonteTexto,
      fontFamily: "Helvetica",
    },
    logo: {
      width: 60,
      height: 60,
      objectFit: "contain",
      marginBottom: 8,
      alignSelf: "center",
    },
    titulo: {
      fontSize: config.tamanhoFonteTitulo,
      fontWeight: 700,
      color: config.corTitulo,
      textAlign: "center",
      marginBottom: 10,
    },
    blocoEndereco: {
      alignSelf: "center",
      marginBottom: 14,
    },
    linhaEndereco: {
      fontSize: config.tamanhoFonteTexto,
      color: config.corTexto,
      textAlign: "left",
      marginBottom: 2,
    },
    grade: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: mmToPt(config.espacamentoFotosMm),
    },
    itemFoto: {
      width: config.fotosPorPagina === 1 ? "100%" : `${100 / Math.min(config.fotosPorPagina, 2) - 2}%`,
      marginBottom: mmToPt(config.espacamentoFotosMm),
    },
    foto: {
      width: "100%",
      height: 220,
      objectFit: "cover",
      borderWidth: config.bordaFoto ? 1 : 0,
      borderColor: config.corBordaFoto,
      borderStyle: "solid",
    },
    legenda: {
      fontSize: config.tamanhoFonteLegenda,
      color: config.corLegenda,
      textAlign: "center",
      marginTop: 3,
    },
    rodape: {
      position: "absolute",
      bottom: margem / 2,
      left: margem,
      right: margem,
      fontSize: 8,
      color: "#9ca3af",
      textAlign: "center",
    },
  });

  const enderecoLinha = `RELATÓRIO FOTOGRÁFICO – ${dados.rua}, Nº ${dados.numero}${
    dados.complemento ? ` ${dados.complemento}` : ""
  }${dados.cidade ? ` – ${dados.cidade.toUpperCase()}` : ""}`;

  return (
    <Document>
      <Page size="A4" style={styles.page} wrap>
        {dados.logoDataUri && <Image src={dados.logoDataUri} style={styles.logo} />}
        <Text style={styles.titulo}>{config.tituloPrincipal}</Text>

        <View style={styles.blocoEndereco}>
          <Text style={styles.linhaEndereco}>{enderecoLinha}</Text>
          <Text style={styles.linhaEndereco}>TIPO DE SERVIÇO: {dados.tipoServico.toUpperCase()}</Text>
          {dados.hidrometros.map((h, i) => (
            <Text key={i} style={styles.linhaEndereco}>
              HIDRÔMETRO INSTALADO Nº {h}
            </Text>
          ))}
          {config.mostrarPeriodo && (dados.dataInicio || dados.dataFim) && (
            <Text style={styles.linhaEndereco}>
              PERÍODO: {dados.dataInicio ?? "—"} {dados.dataFim ? `A ${dados.dataFim}` : ""}
            </Text>
          )}
        </View>

        <View style={styles.grade}>
          {dados.fotos.map((f, i) => (
            <View key={i} style={styles.itemFoto} wrap={false}>
              <Image src={f.dataUri} style={styles.foto} />
              <Text style={styles.legenda}>
                FOTO {i + 1}: {f.legenda}
              </Text>
            </View>
          ))}
        </View>

        {config.rodape && (
          <Text style={styles.rodape} fixed>
            {config.rodape}
          </Text>
        )}
      </Page>
    </Document>
  );
}
