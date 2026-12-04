import { describe, expect, it } from "vitest";
import { readJsonBody } from "@/lib/http";

const post = (body: string, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api", { method: "POST", body, headers });

describe("readJsonBody", () => {
  it("lit un JSON sous la limite", async () => {
    expect(await readJsonBody(post('{"a":1}'), 100)).toEqual({ ok: true, data: { a: 1 } });
  });
  it("refuse un corps trop lourd (413), même sans content-length fiable", async () => {
    const r = await readJsonBody(post(JSON.stringify({ x: "a".repeat(500) })), 100);
    expect(r).toEqual({ ok: false, status: 413 });
  });
  it("refuse un content-length annoncé trop grand", async () => {
    const r = await readJsonBody(post("{}", { "content-length": "999999" }), 100);
    expect(r).toEqual({ ok: false, status: 413 });
  });
  it("refuse un JSON invalide (400)", async () => {
    expect(await readJsonBody(post("{oops"), 100)).toEqual({ ok: false, status: 400 });
  });
});
