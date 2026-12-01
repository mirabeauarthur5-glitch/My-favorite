import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { timingSafeEqual } from "node:crypto";

/*
  Envoi des notifications push.
  Appelée par Supabase (pg_net, déclencheur + pg_cron) avec l'en-tête x-dispatch-secret.
  Ne journalise jamais le contenu des notifications.
*/

export const dynamic = "force-dynamic";

type Row = {
  subscription_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  notification_id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
};

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(req: Request) {
  const secret = process.env.PUSH_DISPATCH_SECRET;
  const given = req.headers.get("x-dispatch-secret") ?? "";
  if (!secret || !sameSecret(given, secret)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://my-favorite-eight.vercel.app", pub, priv);

  // Clé publique uniquement : push_claim vérifie le secret côté base.
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.rpc("push_claim", { p_secret: secret });
  if (error) {
    console.error(JSON.stringify({ scope: "push", step: "claim", code: error.code }));
    return NextResponse.json({ error: "claim_failed" }, { status: 500 });
  }

  const rows = (data ?? []) as Row[];
  let sent = 0;
  let dropped = 0;
  await Promise.all(
    rows.map(async (r) => {
      try {
        await webpush.sendNotification(
          { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
          JSON.stringify({ title: r.title, body: r.body ?? "", link: r.link ?? "/accueil", type: r.type, tag: r.type }),
          { TTL: 60 * 60, urgency: r.type === "message" ? "high" : "normal" }
        );
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          dropped++;
          await supabase.rpc("push_drop_subscription", { p_secret: secret, p_id: r.subscription_id });
        } else {
          console.error(JSON.stringify({ scope: "push", step: "send", status: status ?? "network" }));
        }
      }
    })
  );

  console.info(JSON.stringify({ scope: "push", claimed: rows.length, sent, dropped }));
  return NextResponse.json({ sent, dropped });
}
