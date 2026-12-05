import { describe, expect, it } from "vitest";
import { callClock, parseSignal, ringIsFresh, winsGlare } from "@/lib/call/signal";
import { normalizeIceServers, staticTurn } from "@/lib/call/ice";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("call signalling", () => {
  it("accepts well-formed signals and rejects the rest", () => {
    expect(parseSignal({ t: "ring", call: A, from: B, video: true, at: 1 })?.t).toBe("ring");
    expect(parseSignal({ t: "offer", call: A, from: B, sdp: { type: "offer", sdp: "v=0" } })?.t).toBe("offer");
    expect(parseSignal({ t: "ice", call: A, from: B, candidate: { candidate: "candidate:1", sdpMid: "0", sdpMLineIndex: 0 } })?.t).toBe("ice");
    expect(parseSignal({ t: "ring", call: "pas-un-uuid", from: B, video: true, at: 1 })).toBeNull();
    expect(parseSignal({ t: "boom", call: A, from: B })).toBeNull();
    expect(parseSignal({ t: "offer", call: A, from: B, sdp: { type: "offer", sdp: "x".repeat(20_001) } })).toBeNull();
  });
  it("only one of two crossed calls wins", () => {
    expect(winsGlare(A, B)).toBe(true);
    expect(winsGlare(B, A)).toBe(false);
  });
  it("ignores stale rings", () => {
    const now = 1_000_000;
    expect(ringIsFresh(now - 5_000, now)).toBe(true);
    expect(ringIsFresh(now - 60_000, now)).toBe(false);
    expect(ringIsFresh(now + 60_000, now)).toBe(false);
  });
  it("formats the call clock", () => {
    expect(callClock(42_000)).toBe("0:42");
    expect(callClock(725_000)).toBe("12:05");
    expect(callClock(3_729_000)).toBe("1:02:09");
    expect(callClock(-5)).toBe("0:00");
  });
});

describe("ice servers", () => {
  it("normalises Cloudflare responses (array or single object) and drops port 53", () => {
    const arr = normalizeIceServers({
      iceServers: [
        { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:53"] },
        { urls: ["turn:turn.cloudflare.com:3478?transport=udp", "turn:turn.cloudflare.com:53?transport=udp"], username: "u", credential: "c" },
      ],
    });
    expect(arr).toEqual([
      { urls: ["stun:stun.cloudflare.com:3478"] },
      { urls: ["turn:turn.cloudflare.com:3478?transport=udp"], username: "u", credential: "c" },
    ]);
    expect(normalizeIceServers({ iceServers: { urls: "turn:x:3478", username: "u", credential: "c" } })).toEqual([{ urls: ["turn:x:3478"], username: "u", credential: "c" }]);
    expect(normalizeIceServers(null)).toEqual([]);
  });
  it("reads a static TURN from the environment", () => {
    expect(staticTurn({})).toEqual([]);
    expect(staticTurn({ TURN_URLS: "turn:a:3478, turns:a:5349", TURN_USERNAME: "u", TURN_CREDENTIAL: "p" })).toEqual([{ urls: ["turn:a:3478", "turns:a:5349"], username: "u", credential: "p" }]);
  });
});
