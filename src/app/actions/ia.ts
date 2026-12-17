"use server";

import Anthropic from "@anthropic-ai/sdk";

export interface SugestaoEndereco {
  ok: boolean;
  erro?: string;
  rua?: string | null;
  numero?: string | null;
  confianca?: "alta" | "media" | "baixa";
  observacao?: string;
}

const MIME_SUPORTADO: Record<string, "image/jpeg" | "image/png" | "image/webp"> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/**
 * Analisa uma foto (fachada, placa de rua, numeração do imóvel) e sugere rua/número.
 * Nunca preenche automaticamente: retorna apenas a sugestão para o usuário confirmar.
 */
export async function reconhecerEnderecoPorFoto(formData: FormData): Promise<SugestaoEndereco> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      erro:
        "Reconhecimento por IA não está configurado. Defina a variável de ambiente ANTHROPIC_API_KEY no projeto (Vercel) para habilitar este recurso.",
    };
  }

  const arquivo = formData.get("foto");
  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { ok: false, erro: "Selecione uma foto para analisar." };
  }

  const extensao = arquivo.name.split(".").pop()?.toLowerCase() ?? "";
  const mediaType = MIME_SUPORTADO[extensao];
  if (!mediaType) {
    return { ok: false, erro: "Formato não suportado para análise. Use JPG, PNG ou WEBP." };
  }

  try {
    const buffer = Buffer.from(await arquivo.arrayBuffer());
    const base64 = buffer.toString("base64");

    const client = new Anthropic({ apiKey });
    const resposta = await client.messages.create({
      model: "claude-sonnet-4-5",
      max_tokens: 300,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: mediaType, data: base64 },
            },
            {
              type: "text",
              text:
                "Esta foto é de uma obra/serviço de saneamento no Brasil. Procure por uma placa de nome de rua " +
                "ou pela numeração do imóvel visível na fachada, muro, portão ou fiação. Responda APENAS com um " +
                "JSON válido, sem texto adicional, no formato exato: " +
                '{"rua": string ou null, "numero": string ou null, "confianca": "alta" ou "media" ou "baixa", ' +
                '"observacao": string curta explicando o que foi visto (ou por que não deu para identificar)}. ' +
                "Se não conseguir identificar rua ou número com razoável segurança, retorne null nesse campo " +
                "em vez de adivinhar.",
            },
          ],
        },
      ],
    });

    const textoResposta = resposta.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n");

    const match = textoResposta.match(/\{[\s\S]*\}/);
    if (!match) {
      return { ok: false, erro: "A IA não retornou uma resposta no formato esperado. Tente outra foto." };
    }

    const json = JSON.parse(match[0]) as {
      rua?: string | null;
      numero?: string | null;
      confianca?: "alta" | "media" | "baixa";
      observacao?: string;
    };

    return {
      ok: true,
      rua: json.rua ?? null,
      numero: json.numero ?? null,
      confianca: json.confianca ?? "baixa",
      observacao: json.observacao ?? "",
    };
  } catch (e) {
    return {
      ok: false,
      erro: e instanceof Error ? `Erro ao consultar a IA: ${e.message}` : "Erro desconhecido ao consultar a IA.",
    };
  }
}
