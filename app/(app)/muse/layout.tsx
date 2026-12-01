"use client";
import { MuseProvider } from "@/components/muse/MuseProvider";
import { MuseGate } from "@/components/muse/MuseGate";

export default function MuseLayout({ children }: { children: React.ReactNode }) {
  return (
    <MuseProvider>
      <MuseGate>{children}</MuseGate>
    </MuseProvider>
  );
}
