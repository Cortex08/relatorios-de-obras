import { NextResponse } from "next/server";
import JSZip from "jszip";
import { createClient } from "@/lib/supabase/server";
import { gerarEArmazenarPdf, gerarEArmazenarDocx } from "@/lib/pdf/gerar";

const LIMITE_ZIP = 150;

export async function GET(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ erro: "Sessão expirada." }, { status: 401 });

  const url = new URL(req.url);
  const idsParam = url.searchParams.get("ids");
  const todos = url.searchParams.get("todos") === "1";
  const tipo = (url.searchParams.get("tipo") ?? "pdf") as "pdf" | "docx" | "ambos";

  let ids: string[] = [];
  let truncado = false;

  if (idsParam) {
    ids = idsParam.split(",").map((s) => s.trim()).filter(Boolean);
  } else if (todos) {
    const contrato = url.searchParams.get("contrato") ?? "";
    const nucleo = url.searchParams.get("nucleo") ?? "";
    const rua = url.searchParams.get("rua") ?? "";
    const busca = (url.searchParams.get("busca") ?? "").trim();

    let query = supabase.from("relatorios").select("id").order("created_at", { ascending: false });
    if (contrato) query = query.eq("contrato_id", contrato);
    if (nucleo) query = query.eq("nucleo_id", nucleo);
    if (rua) query = query.eq("rua_id", rua);
    if (busca) query = query.or(`numero.ilike.%${busca}%,complemento.ilike.%${busca}%`);

    const { data, count } = await query.limit(LIMITE_ZIP + 1);
    ids = (data ?? []).map((r) => r.id as string);
    if (count && count > LIMITE_ZIP) truncado = true;
  } else {
    return NextResponse.json({ erro: "Informe ids ou todos=1 com os filtros." }, { status: 400 });
  }

  if (ids.length === 0) {
    return NextResponse.json({ erro: "Nenhum relatório selecionado." }, { status: 400 });
  }
  if (ids.length > LIMITE_ZIP) {
    truncado = true;
    ids = ids.slice(0, LIMITE_ZIP);
  }

  const zip = new JSZip();
  const nomesUsados = new Set<string>();
  const falhas: string[] = [];

  for (const id of ids) {
    try {
      if (tipo === "pdf" || tipo === "ambos") {
        const r = await gerarEArmazenarPdf(id);
        if (r.ok) {
          let nome = `${r.nomeArquivo}.pdf`;
          if (nomesUsados.has(nome)) nome = `${r.nomeArquivo}-${id.slice(0, 6)}.pdf`;
          nomesUsados.add(nome);
          zip.file(nome, r.buffer);
        } else {
          falhas.push(`${id} (pdf): ${r.erro}`);
        }
      }
      if (tipo === "docx" || tipo === "ambos") {
        const r = await gerarEArmazenarDocx(id);
        if (r.ok) {
          let nome = `${r.nomeArquivo}.docx`;
          if (nomesUsados.has(nome)) nome = `${r.nomeArquivo}-${id.slice(0, 6)}.docx`;
          nomesUsados.add(nome);
          zip.file(nome, r.buffer);
        } else {
          falhas.push(`${id} (docx): ${r.erro}`);
        }
      }
    } catch (e) {
      falhas.push(`${id}: ${e instanceof Error ? e.message : "erro desconhecido"}`);
    }
  }

  if (truncado || falhas.length > 0) {
    const linhas = [
      truncado ? `Este lote tem mais relatórios do que o limite por exportação (${LIMITE_ZIP}). Exporte o restante separadamente.` : null,
      falhas.length > 0 ? `Falharam ${falhas.length} documento(s):` : null,
      ...falhas,
    ].filter(Boolean);
    zip.file("AVISO.txt", linhas.join("\n"));
  }

  const conteudo = await zip.generateAsync({ type: "nodebuffer" });

  return new NextResponse(new Uint8Array(conteudo), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="relatorios-${new Date().toISOString().slice(0, 10)}.zip"`,
    },
  });
}
