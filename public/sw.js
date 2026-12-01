// MY FAVORITE service worker.
// - Cache uniquement les ressources statiques (/_next/static, /icons) et la page /offline.
// - Les données privées (API, Supabase, Storage) et les pages de l'app ne sont JAMAIS mises en cache.
// - Navigation en échec (hors ligne) → page /offline.
// - Notifications push : affichage + ouverture du lien interne.
const CACHE = "mf-static-v2";
const OFFLINE_URL = "/offline";
const PRECACHE = ["/icons/icon-192.png", "/icons/icon-512.png"];

// Repli minimal si /offline n'a jamais pu être mise en cache.
const OFFLINE_FALLBACK = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Hors connexion · MY FAVORITE</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:#F8F4E9;color:#23372E;text-align:center;padding:2rem}
h1{font-family:Georgia,serif;font-weight:400}button{min-height:44px;border:0;border-radius:999px;padding:.7rem 1.25rem;background:#23372E;color:#F8F4E9;font-size:1rem}</style>
</head><body><main><h1>Pas de réseau pour l'instant.</h1><p>Dès que la connexion revient, tout reprend.</p>
<button onclick="location.reload()">Réessayer</button></main></body></html>`;

async function cacheOfflinePage(cache) {
  try {
    const res = await fetch(OFFLINE_URL, { cache: "no-store", credentials: "same-origin" });
    // On ignore une redirection (ex. vers /login) : seule la vraie page hors ligne est conservée.
    if (res.ok && !res.redirected) await cache.put(OFFLINE_URL, res);
  } catch {
    /* hors ligne pendant l'installation : le repli inline prendra le relais */
  }
}

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      await c.addAll(PRECACHE).catch(() => {});
      await cacheOfflinePage(c);
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => caches.open(CACHE))
      .then(async (c) => {
        if (!(await c.match(OFFLINE_URL))) await cacheOfflinePage(c);
      })
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigations : réseau d'abord, page hors ligne en cas d'échec. Jamais mises en cache.
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).catch(async () => {
        const cached = await caches.match(OFFLINE_URL);
        return cached || new Response(OFFLINE_FALLBACK, { headers: { "Content-Type": "text/html; charset=utf-8" } });
      })
    );
    return;
  }

  // Ressources statiques versionnées : cache d'abord.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
  }
});

// ───────────── Notifications push ─────────────
function safeLink(link) {
  // Uniquement des chemins internes (« /chat »), jamais « //hote » ni une URL absolue.
  return typeof link === "string" && link.startsWith("/") && !link.startsWith("//") && !link.startsWith("/\\")
    ? link
    : "/accueil";
}

self.addEventListener("push", (e) => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch {
    data = { body: e.data ? e.data.text() : "" };
  }
  const title = data.title || "MY FAVORITE";
  e.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.tag || data.type || undefined,
      data: { link: safeLink(data.link) },
    })
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL(safeLink(e.notification.data && e.notification.data.link), self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          client.navigate && client.navigate(target);
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
