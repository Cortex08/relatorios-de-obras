import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Sidebar } from "@/components/sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("nome, email")
    .eq("id", user.id)
    .single();

  return (
    <div className="flex min-h-screen w-full bg-white">
      <Sidebar nome={profile?.nome ?? user.email ?? "Usuário"} email={profile?.email ?? user.email ?? ""} />
      <main className="flex-1 min-w-0 overflow-x-hidden">{children}</main>
    </div>
  );
}
