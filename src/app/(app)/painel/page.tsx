import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { FilePlus2, FolderUp, FileSpreadsheet, ClipboardList } from "lucide-react";

async function contar(tabela: "relatorios" | "nucleos" | "ruas") {
  const supabase = await createClient();
  const { count, error } = await supabase.from(tabela).select("*", { count: "exact", head: true });
  if (error) return null;
  return count ?? 0;
}

const ATALHOS = [
  { href: "/relatorios/novo", label: "Criar relatório", icon: FilePlus2 },
  { href: "/upload-lote", label: "Enviar pastas em lote", icon: FolderUp },
  { href: "/importar-planilha", label: "Importar planilha", icon: FileSpreadsheet },
  { href: "/relatorios", label: "Ver relatórios", icon: ClipboardList },
];

export default async function PainelPage() {
  const [relatorios, nucleos, ruas] = await Promise.all([
    contar("relatorios"),
    contar("nucleos"),
    contar("ruas"),
  ]);

  const cards = [
    { label: "Relatórios", valor: relatorios },
    { label: "Núcleos", valor: nucleos },
    { label: "Ruas", valor: ruas },
  ];

  return (
    <div className="p-6 md:p-8 max-w-5xl mx-auto">
      <h1 className="text-xl font-semibold text-brand-dark mb-1">Painel</h1>
      <p className="text-sm text-gray-500 mb-6">Resumo geral do sistema</p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-border-subtle p-5 shadow-sm">
            <p className="text-sm text-gray-500">{c.label}</p>
            <p className="text-3xl font-semibold text-brand-dark mt-1">
              {c.valor === null ? "—" : c.valor}
            </p>
          </div>
        ))}
      </div>

      <h2 className="text-sm font-semibold text-gray-700 mb-3">Atalhos</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {ATALHOS.map((a) => {
          const Icon = a.icon;
          return (
            <Link
              key={a.href}
              href={a.href}
              className="flex items-center gap-3 rounded-2xl border border-border-subtle p-4 hover:border-brand hover:bg-brand/5 transition"
            >
              <div className="h-9 w-9 rounded-xl bg-brand/10 text-brand-dark flex items-center justify-center shrink-0">
                <Icon size={18} />
              </div>
              <span className="text-sm font-medium text-gray-700">{a.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
