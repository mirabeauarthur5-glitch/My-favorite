"use client";
import { NewPassword } from "@/components/auth/NewPassword";

export function ApercuMotDePasse() {
  return <NewPassword onSubmit={async () => { await new Promise((r) => setTimeout(r, 400)); return null; }} />;
}
