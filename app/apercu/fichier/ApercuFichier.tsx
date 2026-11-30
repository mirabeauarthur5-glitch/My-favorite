"use client";
import { useEffect, useState } from "react";
import { SharedFile, type FileComment } from "@/components/chat/SharedFile";

// PDF de démonstration généré dans le navigateur : aucun fichier ajouté au projet.
function demoPdf() {
  const txt = "BT /F1 18 Tf 60 760 Td (Notre liste de films) Tj ET";
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${txt.length} >>\nstream\n${txt}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return URL.createObjectURL(new Blob([out], { type: "application/pdf" }));
}

export function ApercuFichier() {
  const [url, setUrl] = useState("#");
  const [comments, setComments] = useState<FileComment[]>([
    { id: "c1", author: "Alex", timeLabel: "Hier · 18:42", text: "Parfait, on garde ces 5 films pour notre soirée !" },
  ]);
  useEffect(() => { const u = demoPdf(); setUrl(u); return () => URL.revokeObjectURL(u); }, []);
  return (
    <SharedFile
      file={{ name: "Notre liste de films.pdf", sizeBytes: 2.4 * 1024 * 1024, mimeType: "application/pdf", sharedBy: "Alex", sharedAtLabel: "Hier", url }}
      comments={comments}
      onComment={(text) => setComments((c) => [...c, { id: crypto.randomUUID(), author: "Mirabeau", timeLabel: "À l'instant", text }])}
    />
  );
}
