"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type EstadoErro =
  | null
  | "credenciais"
  | "conexao"
  | "indisponivel"
  | "sessao_expirada";

function mensagemErro(estado: EstadoErro): string | null {
  switch (estado) {
    case "credenciais":
      return "E-mail ou senha incorretos.";
    case "conexao":
      return "Não foi possível conectar. Verifique sua internet e tente novamente.";
    case "indisponivel":
      return "O serviço está temporariamente indisponível. Tente novamente em instantes.";
    case "sessao_expirada":
      return "Sua sessão expirou. Entre novamente.";
    default:
      return null;
  }
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [entrando, setEntrando] = useState(false);
  const [erro, setErro] = useState<EstadoErro>(null);

  useEffect(() => {
    if (searchParams.get("sessao_expirada") === "1") {
      setErro("sessao_expirada");
    }
  }, [searchParams]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEntrando(true);

    const supabase = createClient();
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: senha,
      });

      if (error) {
        if (error.status === 400 || error.message.toLowerCase().includes("credentials")) {
          setErro("credenciais");
        } else if (error.status && error.status >= 500) {
          setErro("indisponivel");
        } else {
          setErro("conexao");
        }
        setEntrando(false);
        return;
      }

      router.push("/painel");
      router.refresh();
    } catch {
      setErro("conexao");
      setEntrando(false);
    }
  }

  const erroTexto = mensagemErro(erro);

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-white px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand text-white font-bold text-lg mb-3">
            RO
          </div>
          <h1 className="text-xl font-semibold text-brand-dark">Relatórios de Obras</h1>
          <p className="text-sm text-gray-500 mt-1">Acesso restrito à equipe</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-border-subtle p-6 shadow-sm">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
              E-mail
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-border-subtle px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
              placeholder="voce@empresa.com"
            />
          </div>

          <div>
            <label htmlFor="senha" className="block text-sm font-medium text-gray-700 mb-1">
              Senha
            </label>
            <input
              id="senha"
              type="password"
              required
              autoComplete="current-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              className="w-full rounded-lg border border-border-subtle px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
              placeholder="••••••••"
            />
          </div>

          {erroTexto && (
            <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
              {erroTexto}
            </p>
          )}

          <button
            type="submit"
            disabled={entrando}
            className="w-full rounded-lg bg-brand text-white font-medium py-2.5 text-sm hover:opacity-90 disabled:opacity-60 transition"
          >
            {entrando ? "Entrando..." : "Entrar"}
          </button>
        </form>

        <p className="text-xs text-gray-400 text-center mt-6">
          Não tem conta? Peça a um administrador para criar seu acesso.
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
