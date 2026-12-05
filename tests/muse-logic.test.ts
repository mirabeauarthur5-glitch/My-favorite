import { describe, expect, it } from "vitest";
import { apiErrorMessage, NOT_CONFIGURED_TEXT, trimHistory } from "@/lib/muse/errors";
import { museSystemPrompt, toGeminiTurns } from "@/lib/muse/prompt";
import { analysisInput, analysisResult, museChatInput } from "@/lib/muse/schemas";
import { rateLimit } from "@/lib/muse/ratelimit";

describe("muse errors", () => {
  it("not_configured shows the resting message, not retryable", () => {
    const e = apiErrorMessage(503, "not_configured");
    expect(e.message).toBe(NOT_CONFIGURED_TEXT);
    expect(e.message).toBe("MUSE se repose : la clé IA n'est pas encore configurée.");
    expect(e.retryable).toBe(false);
  });
  it("rate limit mentions minutes", () => {
    expect(apiErrorMessage(429, "rate_limited", 125).message).toContain("3 min");
  });
  it("network and unknown are retryable", () => {
    expect(apiErrorMessage(0).retryable).toBe(true);
    expect(apiErrorMessage(502, "unavailable").retryable).toBe(true);
  });
});

describe("history trimming", () => {
  it("keeps last turns, truncates, starts with user", () => {
    const msgs = Array.from({ length: 25 }, (_, i) => ({ role: (i % 2 ? "muse" : "user") as "user" | "muse", text: "x".repeat(5000) }));
    const out = trimHistory(msgs, 20, 4000);
    expect(out.length).toBeLessThanOrEqual(20);
    expect(out[0].role).toBe("user");
    expect(out.every((m) => m.text.length <= 4000)).toBe(true);
  });
});

describe("schemas", () => {
  it("chat input requires last message from user and defaults tone", () => {
    expect(museChatInput.safeParse({ messages: [{ role: "muse", text: "hi" }] }).success).toBe(false);
    const ok = museChatInput.safeParse({ messages: [{ role: "user", text: "salut" }] });
    expect(ok.success && ok.data.tone).toBe("douce");
    expect(museChatInput.safeParse({ messages: [{ role: "user", text: "a" }], extra: 1 }).success).toBe(false);
  });
  it("analysis input and result", () => {
    expect(analysisInput.safeParse({ messageId: "not-a-uuid", text: "a" }).success).toBe(false);
    expect(analysisResult.safeParse({ ton: "doux", emotion: "joie", suggestion: "Parfait." }).success).toBe(true);
    expect(analysisResult.safeParse({ ton: "doux", emotion: "joie" }).success).toBe(false);
  });
});

describe("prompt", () => {
  it("includes tone, safety rules and only explicit memories", () => {
    const p = museSystemPrompt({ tone: "joueuse", memories: ["aime le thé", "  "] });
    expect(p).toContain("joueur");
    expect(p).toContain("professionnel");
    expect(p).toContain("- aime le thé");
    expect(museSystemPrompt({ tone: "douce" })).not.toContain("retenir");
  });
  it("companion name and animal reach the prompt", () => {
    const p = museSystemPrompt({ tone: "douce", companion: { animal: "renard", name: "  Pistache  " } });
    expect(p).toContain("un renard");
    expect(p).toContain("« Pistache »");
    expect(museSystemPrompt({ tone: "douce" })).not.toContain("forme d'");
  });
  it("chat input accepts a companion and rejects an unknown animal", () => {
    const base = { messages: [{ role: "user", text: "coucou" }], tone: "douce" };
    expect(museChatInput.safeParse({ ...base, companion: { animal: "lapin", name: "Noisette" } }).success).toBe(true);
    expect(museChatInput.safeParse({ ...base, companion: { animal: "dragon", name: "X" } }).success).toBe(false);
    expect(museChatInput.safeParse({ ...base, companion: { animal: "lapin", name: "x".repeat(25) } }).success).toBe(false);
  });
  it("gemini turns start with user", () => {
    expect(toGeminiTurns([{ role: "muse", text: "a" }, { role: "user", text: "b" }])).toEqual([{ role: "user", text: "b" }]);
  });
});

describe("rate limit", () => {
  it("blocks after limit within window then frees", () => {
    const k = `t-${Math.random()}`;
    expect(rateLimit(k, 2, 1000, 0).ok).toBe(true);
    expect(rateLimit(k, 2, 1000, 10).ok).toBe(true);
    expect(rateLimit(k, 2, 1000, 20).ok).toBe(false);
    expect(rateLimit(k, 2, 1000, 1500).ok).toBe(true);
  });
});
