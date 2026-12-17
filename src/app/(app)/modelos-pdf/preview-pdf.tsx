"use client";

import { useMemo } from "react";
import { PDFViewer } from "@react-pdf/renderer";
import { RelatorioDocumento } from "@/lib/pdf/RelatorioDocumento";
import type { ModeloPdfConfig } from "@/types/db";

// gera uma imagem de exemplo (retângulo cinza com texto) só para a prévia, nunca usada em documentos reais
function gerarFotoExemplo(): string {
  const canvas = document.createElement("canvas");
  canvas.width = 400;
  canvas.height = 300;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.fillStyle = "#d1d5db";
  ctx.fillRect(0, 0, 400, 300);
  ctx.fillStyle = "#6b7280";
  ctx.font = "22px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("FOTO DE EXEMPLO", 200, 155);
  return canvas.toDataURL("image/png");
}

export default function PreviewPdf({ config, logoDataUri }: { config: ModeloPdfConfig; logoDataUri: string | null }) {
  const fotoExemplo = useMemo(() => gerarFotoExemplo(), []);

  return (
    <PDFViewer width="100%" height="100%" showToolbar={false} style={{ border: "none" }}>
      {RelatorioDocumento({
        dados: {
          rua: "RUA EXEMPLO DE PRÉVIA",
          numero: "123",
          complemento: "C/1",
          nucleo: "Núcleo Exemplo",
          cidade: "São Paulo",
          bairro: "Centro",
          tipoServico: "Substituição de ramal",
          hidrometros: ["Y25LM0000001"],
          dataInicio: "2026-01-10",
          dataFim: "2026-01-12",
          logoDataUri,
          fotos: [
            { dataUri: fotoExemplo, legenda: "ANTES" },
            { dataUri: fotoExemplo, legenda: "DURANTE" },
            { dataUri: fotoExemplo, legenda: "DEPOIS" },
            { dataUri: fotoExemplo, legenda: "HIDRÔMETRO" },
          ],
        },
        config,
      })}
    </PDFViewer>
  );
}
