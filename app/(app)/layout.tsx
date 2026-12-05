import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { SessionProvider } from "@/components/session";
import { BottomNav, SideNav } from "@/components/BottomNav";
import { LaunchSplash } from "@/components/onboarding/LaunchSplash";
import { CallProvider } from "@/components/call/CallProvider";
import { DoorGate } from "@/components/onboarding/DoorGate";
import type { Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data: profiles } = await supabase.from("profiles").select("*");
  const list = (profiles ?? []) as Profile[];
  const me = list.find((p) => p.id === auth.user!.id) ?? null;
  const partner = list.find((p) => p.id !== auth.user!.id) ?? null;

  if (!me) {
    return (
      <main className="flex min-h-dvh items-center justify-center p-8 text-center">
        <p className="text-mute">Ce compte n&apos;a pas accès à MY FAVORITE.</p>
      </main>
    );
  }

  return (
    <SessionProvider userId={auth.user.id} email={auth.user.email ?? ""} me={me} partner={partner}>
      <CallProvider>
      <div className="mx-auto flex h-dvh max-w-6xl">
        <SideNav />
        <div className="mx-auto flex min-w-0 max-w-2xl flex-1 flex-col">
          <main className="min-h-0 flex-1">{children}</main>
          <BottomNav />
        </div>
      </div>
      </CallProvider>
      <DoorGate />
      <LaunchSplash />
    </SessionProvider>
  );
}
