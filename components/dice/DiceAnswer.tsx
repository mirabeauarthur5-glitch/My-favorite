"use client";
import { useEffect, useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { HelpCircle, LockKeyhole, Mic, RotateCcw, TextQuote } from "lucide-react";
import { AudioRecorder, type RecordedAudio } from "@/components/chat/AudioRecorder";
import { VoiceMessage } from "@/components/chat/VoiceMessage";
import { DiceTopBar } from "./DiceParts";
import { DiceMenu } from "./DiceQuestion";

// Répondre à la question : texte ou audio, réponse privée — visuel 011.
export type DiceAnswerPayload =
  | { kind: "texte"; text: string; prive: boolean }
  | { kind: "audio"; audio: RecordedAudio; prive: boolean };

export function DiceAnswer({
  question,
  badge = "Question du jour",
  partnerName,
  maxLength = 500,
  onBack,
  onStop,
  onSubmit,
}: {
  question: string;
  badge?: string;
  partnerName: string;
  maxLength?: number;
  onBack?: () => void;
  onStop?: () => void;
  onSubmit?: (a: DiceAnswerPayload) => void;
}) {
  const reduce = useReducedMotion();
  const ids = useId();
  const [mode, setMode] = useState<"texte" | "audio">("texte");
  const [text, setText] = useState("");
  const [prive, setPrive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [audio, setAudio] = useState<RecordedAudio | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!audio) return setAudioUrl(null);
    const u = URL.createObjectURL(audio.blob);
    setAudioUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [audio]);

  const canSend = mode === "texte" ? text.trim().length > 0 : !!audio;
  const send = () => {
    if (!canSend) return;
    if (mode === "texte") onSubmit?.({ kind: "texte", text: text.trim(), prive });
    else if (audio) onSubmit?.({ kind: "audio", audio, prive });
  };

  if (recording)
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-fond">
        <AudioRecorder
          partnerName={partnerName}
          onCancel={() => setRecording(false)}
          onSend={(a) => {
            setAudio(a);
            setRecording(false);
          }}
        />
      </div>
    );

  const tab = (m: "texte" | "audio", label: string, Icon: typeof Mic) => {
    const on = mode === m;
    return (
      <button
        type="button"
        role="tab"
        id={`${ids}-${m}`}
        aria-selected={on}
        aria-controls={`${ids}-panneau`}
        onClick={() => setMode(m)}
        className={`mf-focus flex h-[54px] flex-1 items-center justify-center gap-2.5 rounded-full text-[1.3rem] font-semibold transition-colors ${
          on ? "bg-foret text-fond" : "border-2 border-[#ddd0b2] text-encre hover:bg-[#f5ead2]"
        }`}
      >
        <Icon className="h-6 w-6" strokeWidth={1.8} aria-hidden />
        {label}
      </button>
    );
  };

  return (
    <div className="theme-ivoire mx-auto flex min-h-dvh w-full max-w-[480px] flex-col pb-[max(env(safe-area-inset-bottom),16px)]">
      <DiceTopBar onBack={onBack} right={<DiceMenu onStop={onStop} />}>
        <h1 className="pl-1 text-[1.75rem] font-bold tracking-[-0.01em] text-foret max-[370px]:text-[1.5rem]">DICE · Répondre</h1>
      </DiceTopBar>

      <main className="flex flex-1 flex-col px-4 pt-5">
        <section aria-labelledby={`${ids}-q`} className="rounded-[30px] bg-[#d7c8b3] p-[7px]">
          <div className="rounded-[24px] bg-[#ece4d7] px-4 pb-4 pt-5">
            <p className="mx-auto flex w-fit items-center gap-2 rounded-[10px] border-2 border-[#e0d4c2] bg-[#f3eee4] px-3.5 py-1 text-[16px] font-medium text-encre">
              <HelpCircle className="h-[18px] w-[18px] text-foret" strokeWidth={2} aria-hidden />
              {badge}
            </p>
            <h2 id={`${ids}-q`} className="mt-4 px-1 font-display text-[1.95rem] leading-[1.12] text-[#1f2a24] max-[370px]:text-[1.75rem]">
              {question}
            </h2>

            <div id={`${ids}-panneau`} role="tabpanel" aria-labelledby={`${ids}-${mode}`} className="mt-4">
              <AnimatePresence mode="wait" initial={false}>
                {mode === "texte" ? (
                  <motion.div key="t" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.18 }} className="relative">
                    <label htmlFor={`${ids}-txt`} className="sr-only">
                      Ta réponse
                    </label>
                    <textarea
                      id={`${ids}-txt`}
                      value={text}
                      maxLength={maxLength}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="Écris ta réponse…"
                      rows={4}
                      className="mf-focus block h-[160px] w-full resize-none rounded-[20px] border-2 border-[#ddd2c0] bg-[#f7f3eb] px-5 pb-10 pt-5 text-[18px] text-encre placeholder:text-[#7a7266]"
                    />
                    <span data-testid="compteur" aria-live="polite" className="pointer-events-none absolute bottom-3 right-4 text-[17px] font-medium text-[#6f695e]">
                      {text.length} / {maxLength}
                    </span>
                  </motion.div>
                ) : (
                  <motion.div key="a" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : 0.18 }}>
                    {audio && audioUrl ? (
                      <div>
                        <VoiceMessage src={audioUrl} durationMs={audio.durationMs} peaks={audio.peaks} title="Ta réponse audio" />
                        <button
                          type="button"
                          onClick={() => setRecording(true)}
                          className="mf-focus mt-2 flex min-h-11 items-center gap-2 px-1 text-[15.5px] font-semibold text-foret"
                        >
                          <RotateCcw className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden />
                          Réenregistrer
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRecording(true)}
                        className="mf-focus flex h-[160px] w-full flex-col items-center justify-center gap-3 rounded-[20px] border-2 border-dashed border-[#cdbfa6] bg-[#f7f3eb] text-encre transition-colors hover:bg-[#fbf8f2]"
                      >
                        <span className="grid h-14 w-14 place-items-center rounded-full bg-foret text-fond">
                          <Mic className="h-7 w-7" strokeWidth={1.8} aria-hidden />
                        </span>
                        <span className="text-[17px] font-semibold">Enregistrer ma réponse</span>
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </section>

        <div role="tablist" aria-label="Type de réponse" className="mt-4 flex gap-3 rounded-[26px] border-2 border-[#e6d9bb] bg-[#f0e5c9] p-2">
          {tab("texte", "Texte", TextQuote)}
          {tab("audio", "Audio", Mic)}
        </div>

        <div className="mt-4 flex min-h-[72px] items-center gap-3 rounded-[24px] border-2 border-[#ddd2c0] bg-[#f7f3eb] px-5">
          <LockKeyhole className="h-6 w-6 shrink-0 text-encre" strokeWidth={1.8} aria-hidden />
          <div className="min-w-0 flex-1">
            <p id={`${ids}-prive`} className="text-[1.25rem] font-semibold text-encre">
              Réponse privée
            </p>
            <p id={`${ids}-prive-d`} className="text-[13.5px] leading-snug text-[#6f695e]">
              {prive ? `Révélée à ${partnerName} quand vous aurez répondu tous les deux.` : `${partnerName} la verra dès l'envoi.`}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prive}
            aria-labelledby={`${ids}-prive`}
            aria-describedby={`${ids}-prive-d`}
            onClick={() => setPrive((p) => !p)}
            className={`mf-focus relative h-[46px] w-[84px] shrink-0 rounded-full border-2 border-foret transition-colors ${prive ? "bg-foret" : "bg-[#d9cfbd]"}`}
          >
            <motion.span
              className="absolute left-[3px] top-[3px] h-9 w-9 rounded-full bg-fond shadow-[0_2px_4px_rgb(20_35_28/.3)]"
              animate={{ x: prive ? 38 : 0 }}
              transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 32 }}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={send}
          disabled={!canSend}
          className="mf-focus mt-5 grid h-[70px] w-full place-items-center rounded-[26px] bg-foret text-[1.55rem] font-semibold text-fond transition-colors hover:bg-foret-2 disabled:cursor-not-allowed disabled:bg-[#7f8d84] disabled:text-[#eef0ea]"
        >
          Envoyer ma réponse
        </button>
        <p className="mt-4 pr-9 text-center text-[13.5px] text-encre">Votre réponse est partagée seulement avec l&apos;autre personne.</p>
        {/* Espace réservé à la mascotte (dessinée à part). */}
        <div className="h-6" aria-hidden />
      </main>
    </div>
  );
}
