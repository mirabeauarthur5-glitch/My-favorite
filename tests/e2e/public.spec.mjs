// Tests e2e des parcours publics (sans compte).
// Lancement : voir la section « Tests » du README.
//   npm run build && npx next start -p 3100 &
//   node --test tests/e2e/
// Playwright n'est pas une dépendance du projet : il est résolu depuis l'installation
// globale (NODE_PATH) via createRequire.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = (process.env.E2E_URL || "http://localhost:3100").replace(/\/$/, "");

/** @type {import("playwright").Browser} */
let browser;

before(async () => {
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
});

async function newPage(opts = {}) {
  const context = await browser.newContext({ locale: "fr-FR", ...opts });
  const page = await context.newPage();
  return { context, page };
}

/** Vérifications d'accessibilité minimales, sans dépendance : noms accessibles et labels. */
async function a11yIssues(page) {
  return page.evaluate(() => {
    const issues = [];
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return s.display !== "none" && s.visibility !== "hidden" && (r.width > 0 || r.height > 0 || s.position === "absolute");
    };
    const textOf = (id) => id.split(/\s+/).map((i) => document.getElementById(i)?.textContent?.trim() ?? "").join(" ").trim();
    const nameOf = (el) =>
      (el.getAttribute("aria-label") || "").trim() ||
      (el.getAttribute("aria-labelledby") ? textOf(el.getAttribute("aria-labelledby")) : "") ||
      (el.textContent || "").trim() ||
      (el.getAttribute("title") || "").trim() ||
      [...el.querySelectorAll("img[alt],svg[aria-label]")].map((i) => i.getAttribute("alt") || i.getAttribute("aria-label")).join(" ").trim();

    for (const b of document.querySelectorAll("button, [role=button], a[href]")) {
      if (!visible(b) && !b.matches(".sr-only")) continue;
      if (!nameOf(b)) issues.push(`sans nom accessible : <${b.tagName.toLowerCase()} class="${b.className}">`);
    }
    for (const i of document.querySelectorAll("input, select, textarea")) {
      if (i.type === "hidden") continue;
      const id = i.id;
      const labelled =
        (i.getAttribute("aria-label") || "").trim() ||
        (i.getAttribute("aria-labelledby") ? textOf(i.getAttribute("aria-labelledby")) : "") ||
        (id && document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent?.trim()) ||
        i.closest("label")?.textContent?.trim();
      if (!labelled) issues.push(`champ sans label : <${i.tagName.toLowerCase()} id="${id}" name="${i.name}">`);
    }
    // Pas d'élément interactif imbriqué dans un autre.
    for (const el of document.querySelectorAll("a[href] button, a[href] a[href], button button, button a[href]")) {
      issues.push(`élément interactif imbriqué : <${el.tagName.toLowerCase()}>`);
    }
    return issues;
  });
}

test("/ redirige vers /login sans session", async () => {
  const { context, page } = await newPage();
  await page.goto(`${BASE}/`);
  await page.waitForURL(/\/login$/);
  assert.match(new URL(page.url()).pathname, /^\/login$/);
  await context.close();
});

test("/accueil redirige vers /login sans session", async () => {
  const { context, page } = await newPage();
  const res = await page.goto(`${BASE}/accueil`);
  assert.ok(res, "réponse attendue");
  assert.equal(new URL(page.url()).pathname, "/login");
  await context.close();
});

test("d'autres pages privées redirigent aussi vers /login", async () => {
  const { context, page } = await newPage();
  for (const p of ["/chat", "/dice", "/decouvrir", "/challenges", "/surprises", "/muse", "/profil", "/surnoms", "/lui", "/settings", "/moments"]) {
    await page.goto(`${BASE}${p}`);
    assert.equal(new URL(page.url()).pathname, "/login", `${p} devrait rediriger`);
  }
  await context.close();
});

test("la page de connexion affiche le titre, l'e-mail, le mot de passe et le bouton", async () => {
  const { context, page } = await newPage();
  await page.goto(`${BASE}/login`);
  await page.getByRole("heading", { level: 1, name: "MY FAVORITE" }).waitFor();
  const email = page.getByLabel("Adresse e-mail");
  assert.equal(await email.getAttribute("type"), "email");
  assert.ok(await email.isVisible());
  assert.equal(await page.getByLabel("Mot de passe", { exact: true }).getAttribute("type"), "password");
  assert.ok(await page.getByRole("button", { name: /^Entrer/ }).isVisible());
  // Le code par e-mail reste accessible (première connexion ou oubli).
  await page.getByRole("button", { name: /Recevoir un code/ }).click();
  // Transition animée entre les deux formulaires : on attend le second.
  await page.getByRole("button", { name: /Recevoir mon code/ }).waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "fr");
  await context.close();
});

test("une adresse invalide affiche un message de validation", async () => {
  const { context, page } = await newPage();
  await page.goto(`${BASE}/login`);
  await page.getByRole("button", { name: /Recevoir un code/ }).click();
  await page.getByRole("button", { name: /Recevoir mon code/ }).waitFor();
  await page.getByLabel("Adresse e-mail").fill("pas-une-adresse");
  await page.getByRole("button", { name: /Recevoir mon code/ }).click();
  const alert = page.locator("#login-error[role=alert]");
  await alert.waitFor();
  assert.match(await alert.textContent(), /ne semble pas valide/);
  assert.equal(await page.getByLabel("Adresse e-mail").getAttribute("aria-invalid"), "true");
  // On reste sur l'étape e-mail.
  assert.ok(await page.getByRole("button", { name: /Recevoir mon code/ }).isVisible());
  await context.close();
});

test("thème sombre : localStorage mf-theme=dark pose data-theme=\"dark\"", async () => {
  const { context, page } = await newPage({ colorScheme: "light" });
  await context.addInitScript(() => localStorage.setItem("mf-theme", "dark"));
  await page.goto(`${BASE}/login`);
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert.equal(bg, "rgb(35, 55, 46)"); // --base-forest-deep, jamais noir
  await context.close();
});

test("thème clair par défaut (auto + système clair)", async () => {
  const { context, page } = await newPage({ colorScheme: "light" });
  await page.goto(`${BASE}/login`);
  assert.equal(await page.locator("html").getAttribute("data-theme"), "light");
  await context.close();
});

test("/offline s'affiche sans session", async () => {
  const { context, page } = await newPage();
  const res = await page.goto(`${BASE}/offline`);
  assert.equal(res?.status(), 200);
  assert.equal(new URL(page.url()).pathname, "/offline");
  await page.getByRole("heading", { level: 1, name: /Pas de réseau/ }).waitFor();
  assert.ok(await page.getByRole("button").first().isVisible());
  await context.close();
});

test("manifest.webmanifest utilise la nouvelle palette", async () => {
  const res = await fetch(`${BASE}/manifest.webmanifest`);
  assert.equal(res.status, 200);
  const m = await res.json();
  assert.equal(m.name, "MY FAVORITE");
  assert.equal(m.lang, "fr");
  assert.equal(m.start_url, "/accueil");
  assert.equal(m.background_color.toLowerCase(), "#f8f4e9");
  assert.equal(m.theme_color.toLowerCase(), "#2a4137");
  assert.ok(m.icons.some((i) => i.purpose === "maskable"), "icône maskable attendue");
  for (const icon of m.icons) {
    const r = await fetch(`${BASE}${icon.src}`);
    assert.equal(r.status, 200, `${icon.src} accessible`);
  }
});

test("pas de défilement horizontal à 360px sur /login (et /offline)", async () => {
  const { context, page } = await newPage({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  for (const p of ["/login", "/offline"]) {
    await page.goto(`${BASE}${p}`);
    await page.waitForLoadState("networkidle");
    const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    assert.ok(sw <= cw, `${p} : scrollWidth ${sw} > clientWidth ${cw}`);
  }
  await context.close();
});

test("accessibilité de base sur /login et /offline", async () => {
  const { context, page } = await newPage();
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Adresse e-mail").waitFor();
  assert.deepEqual(await a11yIssues(page), []);
  await page.goto(`${BASE}/offline`);
  assert.deepEqual(await a11yIssues(page), []);
  await context.close();
});

test("aucun texte utile sous 12px sur /login", async () => {
  const { context, page } = await newPage();
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Adresse e-mail").waitFor();
  const small = await page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 12)
      .map((el) => el.textContent.trim().slice(0, 40))
  );
  assert.deepEqual(small, []);
  await context.close();
});
