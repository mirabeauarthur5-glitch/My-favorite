"use client";
import { supabaseBrowser } from "./supabase/client";
import type { MediaAsset } from "./types";

const MAX_BYTES = 25 * 1024 * 1024;
const urlCache = new Map<string, { url: string; exp: number }>();
const assetCache = new Map<string, MediaAsset>();

function extFrom(name: string, mime: string) {
  const fromName = name.includes(".") ? name.split(".").pop()! : "";
  if (fromName && fromName.length <= 5) return fromName.toLowerCase();
  const fromMime = mime.split("/")[1]?.split(";")[0] ?? "bin";
  return fromMime.replace("mpeg", "mp3").replace("x-m4a", "m4a");
}

async function imageSize(file: Blob): Promise<{ width: number; height: number } | null> {
  try {
    const bmp = await createImageBitmap(file);
    const r = { width: bmp.width, height: bmp.height };
    bmp.close();
    return r;
  } catch {
    return null;
  }
}

/** Downscale large photos client-side to keep uploads fast on mobile data. */
async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.size < 600_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const max = 1920;
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

export async function uploadMedia(
  input: Blob,
  opts: { name?: string; kind?: MediaAsset["kind"]; durationMs?: number; waveform?: number[] } = {}
): Promise<MediaAsset> {
  const supabase = supabaseBrowser();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error("Session expirée");

  const name = opts.name ?? (input instanceof File ? input.name : "media");
  let blob: Blob = input;
  const kind: MediaAsset["kind"] =
    opts.kind ?? (input.type.startsWith("image/") ? "image" : input.type.startsWith("audio/") ? "audio" : "file");
  if (input.type.startsWith("video/")) throw new Error("Les vidéos ne sont pas prises en charge");
  if (kind === "image" && input instanceof File) blob = await compressImage(input);
  if (blob.size > MAX_BYTES) throw new Error("Fichier trop lourd (25 Mo max)");

  const mime = blob.type || "application/octet-stream";
  const path = `${auth.user.id}/${crypto.randomUUID()}.${extFrom(name, mime)}`;
  const up = await supabase.storage.from("private-media").upload(path, blob, { contentType: mime, upsert: false });
  if (up.error) throw new Error(up.error.message);

  const dims = kind === "image" ? await imageSize(blob) : null;
  const { data, error } = await supabase
    .from("media_assets")
    .insert({
      kind,
      path,
      mime_type: mime,
      size_bytes: blob.size,
      original_name: name.slice(0, 200),
      duration_ms: opts.durationMs ?? null,
      waveform: opts.waveform ?? null,
      width: dims?.width ?? null,
      height: dims?.height ?? null,
    })
    .select()
    .single();
  if (error) {
    await supabase.storage.from("private-media").remove([path]);
    throw new Error(error.message);
  }
  assetCache.set(data.id, data as MediaAsset);
  return data as MediaAsset;
}

export async function getAsset(id: string): Promise<MediaAsset | null> {
  if (assetCache.has(id)) return assetCache.get(id)!;
  const { data } = await supabaseBrowser().from("media_assets").select("*").eq("id", id).maybeSingle();
  if (data) assetCache.set(id, data as MediaAsset);
  return (data as MediaAsset) ?? null;
}

export async function signedUrl(path: string): Promise<string | null> {
  const hit = urlCache.get(path);
  if (hit && hit.exp > Date.now()) return hit.url;
  const { data } = await supabaseBrowser().storage.from("private-media").createSignedUrl(path, 3600);
  if (!data?.signedUrl) return null;
  urlCache.set(path, { url: data.signedUrl, exp: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}

export async function computeWaveform(blob: Blob, bars = 48): Promise<number[]> {
  try {
    const buf = await blob.arrayBuffer();
    const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const audio = await ctx.decodeAudioData(buf);
    const ch = audio.getChannelData(0);
    const size = Math.floor(ch.length / bars) || 1;
    const out: number[] = [];
    for (let i = 0; i < bars; i++) {
      let sum = 0;
      for (let j = 0; j < size; j++) sum += Math.abs(ch[i * size + j] ?? 0);
      out.push(sum / size);
    }
    ctx.close();
    const max = Math.max(...out, 0.0001);
    return out.map((v) => Math.round((v / max) * 100) / 100);
  } catch {
    return Array.from({ length: bars }, (_, i) => 0.3 + 0.4 * Math.abs(Math.sin(i * 0.7)));
  }
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} Ko`;
  return `${(n / 1024 / 1024).toFixed(1)} Mo`;
}
