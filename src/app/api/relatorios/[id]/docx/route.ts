import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { gerarEArmazenarDocx } from "@/lib/pdf/gerar";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ erro: "Sessão expirada." }, { status: 401 });

  const resultado = await gerarEArmazenarDocx(id);
  if (!resultado.ok) return NextResponse.json({ erro: resultado.erro }, { status: 404 });

  return new NextResponse(new Uint8Array(resultado.buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${resultado.nomeArquivo}.docx"`,
    },
  });
}
