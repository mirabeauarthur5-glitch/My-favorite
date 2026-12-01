import type { Metadata } from "next";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";

export const metadata: Metadata = { title: "Bienvenue · MY FAVORITE" };

/* Premier lancement sur un appareil (clé locale « mf-onboarded » absente) : accueil guidé. */
export default function BienvenuePage() {
  return <OnboardingFlow />;
}
