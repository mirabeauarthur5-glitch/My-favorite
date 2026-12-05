import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { PUBLIC_STUN, normalizeIceServers, staticTurn, type IceServer } from "@/lib/call/ice";

/*
  GET /api/call/ice : serveurs ICE pour un appel (membres connectés uniquement).
  Les clés TURN restent sur le serveur ; seuls des identifiants éphémères sont renvoyés.
*/
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: noStore });

  let turn: IceServer[] = [];
  const keyId = process.env.CLOUDFLARE_TURN_KEY_ID;
  const token = process.env.CLOUDFLARE_TURN_API_TOKEN;
  if (keyId && token) {
    try {
      const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ttl: 3 * 60 * 60 }),
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      });
      if (res.ok) turn = normalizeIceServers(await res.json());
    } catch {
      /* relais indisponible : on continue avec STUN seul */
    }
  }
  if (!turn.length) turn = staticTurn(process.env);

  return NextResponse.json({ iceServers: [...PUBLIC_STUN, ...turn], relay: turn.length > 0 }, { headers: noStore });
}
