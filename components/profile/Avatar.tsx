"use client";
import { useEffect, useState } from "react";
import { signedUrl } from "@/lib/media";
import { cn } from "@/lib/format";
import { initials } from "./utils";

/** Avatar : photo (chemin privé signé) ou initiales sur fond sauge. */
export function Avatar({ path, name, size = 64, className }: { path: string | null | undefined; name: string | null | undefined; size?: number; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setUrl(null);
    setFailed(false);
    if (path) signedUrl(path).then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [path]);

  const style = { width: size, height: size };
  if (url && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={name ? `Photo de ${name}` : "Photo de profil"} style={style} onError={() => setFailed(true)} className={cn("shrink-0 rounded-full border border-line object-cover", className)} />;
  }
  return (
    <span
      role="img"
      aria-label={name ? `Initiales de ${name}` : "Profil"}
      style={{ ...style, fontSize: Math.max(14, size * 0.38) }}
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-sage font-serif text-ink", className)}
    >
      {initials(name)}
    </span>
  );
}
