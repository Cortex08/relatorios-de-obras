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
    paginaCapa: {
      padding: margem,
      fontSize: config.tamanhoFonteTexto,
      fontFamily: "Helvetica",
      justifyContent: "center",
      alignItems: "center",
    },
    logo: {
      width: 60,
      height: 60,
      objectFit: "contain",
      marginBottom: 8,
      alignSelf: "center",
    },
    logoCapa: {
      width: 110,
      height: 110,
      objectFit: "contain",
      marginBottom: 16,
    },
    titulo: {
      fontSize: config.tamanhoFonteTitulo,
      fontWeight: 700,
      color: config.corTitulo,
      textAlign: "center",
      marginBottom: 10,
    },
    tituloCapa: {
      fontSize: config.tamanhoFonteTitulo * 1.3,
      fontWeight: 700,
      color: config.corTitulo,
      textAlign: "center",
      marginBottom: 18,
    },
    tituloRepetido: {
      fontSize: Math.max(config.tamanhoFonteTitulo - 2, 8),
      fontWeight: 700,
      color: config.corTitulo,
      textAlign: "center",
      marginBottom: 10,
    },
    blocoEndereco: {
      alignSelf: "center",
      marginBottom: 14,
    },
    blocoEnderecoCapa: {
      alignSelf: "center",
      marginBottom: 14,
      alignItems: "center",
    },
    linhaEndereco: {
      fontSize: config.tamanhoFonteTexto,
      color: config.corTexto,
      textAlign: "left",
      marginBottom: 2,
    },
    linhaEnderecoCapa: {
      fontSize: config.tamanhoFonteTexto + 1,
      color: config.corTexto,
      textAlign: "center",
      marginBottom: 4,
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
    logoFixo: {
      position: "absolute",
      top: margem / 2,
      left: 0,
      right: 0,
      alignItems: "center",
    },
  });

  const enderecoLinha = `RELATÓRIO FOTOGRÁFICO – ${dados.rua}, Nº ${dados.numero}${
    dados.complemento ? ` ${dados.complemento}` : ""
  }${dados.cidade ? ` – ${dados.cidade.toUpperCase()}` : ""}`;

  const blocoEndereco = (capa: boolean) => (
    <View style={capa ? styles.blocoEnderecoCapa : styles.blocoEndereco}>
      <Text style={capa ? styles.linhaEnderecoCapa : styles.linhaEndereco}>{enderecoLinha}</Text>
      <Text style={capa ? styles.linhaEnderecoCapa : styles.linhaEndereco}>
        TIPO DE SERVIÇO: {dados.tipoServico.toUpperCase()}
      </Text>
      {dados.hidrometros.map((h, i) => (
        <Text key={i} style={capa ? styles.linhaEnderecoCapa : styles.linhaEndereco}>
          HIDRÔMETRO INSTALADO Nº {h}
        </Text>
      ))}
      {config.mostrarPeriodo && (dados.dataInicio || dados.dataFim) && (
        <Text style={capa ? styles.linhaEnderecoCapa : styles.linhaEndereco}>
          PERÍODO: {dados.dataInicio ?? "—"} {dados.dataFim ? `A ${dados.dataFim}` : ""}
        </Text>
      )}
    </View>
  );

  const logoFixoTopo = dados.logoDataUri && config.mostrarLogoTodasPaginas && (
    <View fixed style={styles.logoFixo}>
      <Image src={dados.logoDataUri} style={{ width: 40, height: 40, objectFit: "contain" }} />
    </View>
  );

  const rodapeFixo = config.rodape && (
    <Text style={styles.rodape} fixed>
      {config.rodape}
    </Text>
  );

  const grade = (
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
  );

  if (config.capaSeparada) {
    return (
      <Document>
        <Page size="A4" style={styles.paginaCapa}>
          {dados.logoDataUri && <Image src={dados.logoDataUri} style={styles.logoCapa} />}
          <Text style={styles.tituloCapa}>{config.tituloPrincipal}</Text>
          {blocoEndereco(true)}
        </Page>
        <Page size="A4" style={styles.page} wrap>
          {logoFixoTopo}
          <Text style={styles.tituloRepetido} fixed>
            {enderecoLinha}
          </Text>
          {grade}
          {rodapeFixo}
        </Page>
      </Document>
    );
  }

  return (
    <Document>
      <Page size="A4" style={styles.page} wrap>
        {logoFixoTopo}
        {dados.logoDataUri && !config.mostrarLogoTodasPaginas && <Image src={dados.logoDataUri} style={styles.logo} />}
        <Text style={styles.titulo}>{config.tituloPrincipal}</Text>
        {blocoEndereco(false)}
        {grade}
        {rodapeFixo}
      </Page>
    </Document>
  );
}
