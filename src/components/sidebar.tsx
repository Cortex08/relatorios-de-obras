"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  FilePlus2,
  FolderUp,
  FileSpreadsheet,
  ClipboardList,
  Settings2,
  FileCog,
  Menu,
  X,
  LogOut,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface ItemNav {
  href: string;
  label: string;
  icon: React.ElementType;
}

interface GrupoNav {
  titulo: string;
  itens: ItemNav[];
}

const GRUPOS: GrupoNav[] = [
  {
    titulo: "Início",
    itens: [{ href: "/painel", label: "Painel", icon: LayoutDashboard }],
  },
  {
    titulo: "Criar",
    itens: [
      { href: "/relatorios/novo", label: "Novo relatório", icon: FilePlus2 },
      { href: "/upload-lote", label: "Upload em lote", icon: FolderUp },
      { href: "/importar-planilha", label: "Importar planilha", icon: FileSpreadsheet },
    ],
  },
  {
    titulo: "Gestão",
    itens: [
      { href: "/relatorios", label: "Relatórios", icon: ClipboardList },
      { href: "/cadastros", label: "Cadastros", icon: Settings2 },
      { href: "/modelos-pdf", label: "Modelos de PDF", icon: FileCog },
    ],
  },
];

export function Sidebar({ nome, email }: { nome: string; email: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [recolhida, setRecolhida] = useState(false);
  const [abertaMobile, setAbertaMobile] = useState(false);

  async function sair() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const conteudo = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center gap-2 px-4 h-16 border-b border-border-subtle shrink-0">
        <div className="h-8 w-8 rounded-lg bg-brand text-white flex items-center justify-center font-bold text-sm shrink-0">
          RO
        </div>
        {!recolhida && (
          <span className="font-semibold text-brand-dark text-sm truncate">Relatórios de Obras</span>
        )}
        <button
          className="ml-auto hidden md:flex text-gray-400 hover:text-gray-600"
          onClick={() => setRecolhida((v) => !v)}
          aria-label="Recolher menu"
        >
          <Menu size={18} />
        </button>
        <button
          className="ml-auto md:hidden text-gray-400 hover:text-gray-600"
          onClick={() => setAbertaMobile(false)}
          aria-label="Fechar menu"
        >
          <X size={18} />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-5">
        {GRUPOS.map((grupo) => (
          <div key={grupo.titulo}>
            {!recolhida && (
              <p className="px-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400 mb-1">
                {grupo.titulo}
              </p>
            )}
            <ul className="space-y-0.5">
              {grupo.itens.map((item) => {
                const ativo = pathname === item.href || pathname.startsWith(item.href + "/");
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setAbertaMobile(false)}
                      title={recolhida ? item.label : undefined}
                      className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition ${
                        ativo
                          ? "bg-brand/10 text-brand-dark font-medium"
                          : "text-gray-600 hover:bg-gray-50"
                      }`}
                    >
                      <Icon size={18} className="shrink-0" />
                      {!recolhida && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-border-subtle p-3 shrink-0">
        {!recolhida && (
          <div className="mb-2 px-1">
            <p className="text-sm font-medium text-gray-800 truncate">{nome}</p>
            <p className="text-xs text-gray-400 truncate">{email}</p>
          </div>
        )}
        <button
          onClick={sair}
          className="flex items-center gap-2 w-full rounded-lg px-2.5 py-2 text-sm text-gray-600 hover:bg-gray-50"
        >
          <LogOut size={18} />
          {!recolhida && <span>Sair</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* desktop */}
      <aside
        className={`hidden md:block shrink-0 border-r border-border-subtle transition-all duration-150 ${
          recolhida ? "w-[72px]" : "w-64"
        }`}
      >
        {conteudo}
      </aside>

      {/* mobile trigger */}
      <button
        className="md:hidden fixed top-3 left-3 z-30 bg-white border border-border-subtle rounded-lg p-2 shadow-sm"
        onClick={() => setAbertaMobile(true)}
        aria-label="Abrir menu"
      >
        <Menu size={18} />
      </button>

      {/* mobile drawer */}
      {abertaMobile && (
        <div className="md:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/30" onClick={() => setAbertaMobile(false)} />
          <aside className="absolute left-0 top-0 h-full w-72 shadow-xl">{conteudo}</aside>
        </div>
      )}
    </>
  );
}
