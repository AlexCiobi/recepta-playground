"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { looksUnfinished } from "./endpointing";

/**
 * Browser speech, both directions, with no vendor behind it.
 *
 * Recognition is Chrome and Safari only (prefixed there). Synthesis is
 * everywhere, but a Romanian voice is not: macOS has one, Windows usually has
 * one, Android depends on the device. When none is found we still speak, in
 * whatever voice exists, and say so.
 */

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionEvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};
type RecognitionCtor = new () => Recognition;

/** A pause this long after a sentence that reads as finished ends the utterance. */
const COMPLETE_MS = 1200;
/** …and this long after one that reads as unfinished — "vreau un detartraj și",
 *  "stați să mă gândesc", "ăăă". See `looksUnfinished`. */
const UNFINISHED_MS = 4000;
/** Nothing at all heard for this long: hand the turn back as silence. */
const IDLE_MS = 20_000;
/** One utterance never runs longer than this. */
const MAX_UTTERANCE_MS = 60_000;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useSpeech() {
  const [canListen] = useState(() => !!recognitionCtor());
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [voiceIsRomanian, setVoiceIsRomanian] = useState(true);
  const recognition = useRef<Recognition | null>(null);
  /** Ends the current `listen` from outside, e.g. on hang-up. */
  const cancelListen = useRef<(() => void) | null>(null);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (typeof speechSynthesis === "undefined") return;

    const pick = () => {
      const voices = speechSynthesis.getVoices();
      if (!voices.length) return;
      const ro = voices.filter((v) => v.lang.toLowerCase().startsWith("ro"));
      // Prefer a non-"compact"/enhanced voice when several exist.
      const best =
        ro.find((v) => /enhanced|premium|natural/i.test(v.name)) ??
        ro.find((v) => !/compact/i.test(v.name)) ??
        ro[0] ??
        voices.find((v) => v.default) ??
        voices[0];
      setVoice(best);
      setVoiceIsRomanian(ro.length > 0);
    };
    pick();
    speechSynthesis.addEventListener("voiceschanged", pick);
    return () => speechSynthesis.removeEventListener("voiceschanged", pick);
  }, []);

  /**
   * Listen for one utterance. Resolves with the transcript ("" if nothing).
   *
   * Endpointing is done here, not left to the browser. Browsers stop
   * recognising at the first short silence — mid-sentence, for anyone who
   * pauses to think — and Safari marks a phrase final late or never. So:
   * recognition runs continuously, everything heard is accumulated, and only
   * a real pause (`PAUSE_MS`) after speech ends the utterance. If the browser
   * gives up early anyway, a fresh recogniser is started and the text kept.
   */
  const listen = useCallback((onInterim?: (text: string) => void): Promise<string> => {
    const Ctor = recognitionCtor();
    if (!Ctor) return Promise.reject(new Error("unsupported"));
    return new Promise((resolve, reject) => {
      let finalText = "";
      let interimText = "";
      let settled = false;
      let stopping = false;
      let silence: ReturnType<typeof setTimeout> | null = null;
      let idle: ReturnType<typeof setTimeout> | null = null;

      const heard = () => (finalText + (interimText ? " " + interimText : "")).replace(/\s+/g, " ").trim();

      const finish = (text: string) => {
        if (settled) return;
        settled = true;
        stopping = true;
        if (silence) clearTimeout(silence);
        if (idle) clearTimeout(idle);
        clearTimeout(ceiling);
        try {
          recognition.current?.abort();
        } catch {}
        recognition.current = null;
        resolve(text.trim());
      };
      const endUtterance = () => finish(heard());
      // Hanging up must end this promise too, or the restart-on-end logic
      // would bring the microphone straight back.
      cancelListen.current = () => finish("");

      // Nobody talks for this long in one breath; the recogniser is stuck.
      const ceiling = setTimeout(endUtterance, MAX_UTTERANCE_MS);
      // Nothing at all said for a while: give the turn back (as silence).
      idle = setTimeout(() => {
        if (!heard()) finish("");
      }, IDLE_MS);

      const begin = () => {
        const r = new Ctor();
        recognition.current = r;
        r.lang = "ro-RO";
        r.continuous = true;
        r.interimResults = true;
        r.maxAlternatives = 1;

        r.onresult = (e) => {
          let interim = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const res = e.results[i];
            if (res.isFinal) {
              finalText = (finalText + " " + res[0].transcript).trim();
            } else interim += res[0].transcript;
          }
          interimText = interim;
          const soFar = heard();
          onInterim?.(soFar);
          // Speech is happening: (re)arm the pause detector, with a longer
          // fuse when the words say the caller is not done.
          if (silence) clearTimeout(silence);
          silence = setTimeout(endUtterance, looksUnfinished(soFar) ? UNFINISHED_MS : COMPLETE_MS);
        };
        r.onerror = (e) => {
          if (settled || stopping) return;
          // "no-speech" and "aborted" are silences, not failures; the browser
          // may fire them and end — onend restarts us.
          if (e.error !== "no-speech" && e.error !== "aborted") {
            settled = true;
            clearTimeout(ceiling);
            if (idle) clearTimeout(idle);
            reject(new Error(e.error));
          }
        };
        r.onend = () => {
          if (settled || stopping) return;
          // The browser stopped on its own, before the pause we asked for.
          // Interim text is lost with the old recogniser; keep what was final.
          if (interimText && !finalText.endsWith(interimText)) {
            finalText = (finalText + " " + interimText).trim();
            interimText = "";
          }
          try {
            begin();
          } catch {
            endUtterance();
          }
        };
        r.start();
      };

      try {
        begin();
      } catch (err) {
        settled = true;
        clearTimeout(ceiling);
        if (idle) clearTimeout(idle);
        reject(err);
      }
    });
  }, []);

  const stopListening = useCallback(() => {
    cancelListen.current?.();
    cancelListen.current = null;
    try {
      recognition.current?.abort();
    } catch {}
    recognition.current = null;
  }, []);

  /**
   * Speak, resolving when done. `onBoundary` fires per word where supported.
   * With `queue`, the utterance waits for whatever is already being said —
   * that is how a streamed reply is spoken sentence by sentence without the
   * second sentence cutting off the first.
   */
  const speak = useCallback(
    (text: string, onBoundary?: () => void, queue = false): Promise<void> => {
      if (typeof speechSynthesis === "undefined" || !text.trim()) return Promise.resolve();
      return new Promise((resolve) => {
        if (!queue) speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        utterance.current = u;
        if (voice) u.voice = voice;
        u.lang = voice?.lang ?? "ro-RO";
        u.rate = 1.02;
        u.pitch = 1;
        u.onboundary = () => onBoundary?.();
        u.onend = () => resolve();
        u.onerror = () => resolve();
        speechSynthesis.speak(u);
        // Safari sometimes never fires onend for a cancelled utterance.
        const guard = setInterval(() => {
          if (!speechSynthesis.speaking && !speechSynthesis.pending) {
            clearInterval(guard);
            resolve();
          }
        }, 500);
      });
    },
    [voice],
  );

  const stopSpeaking = useCallback(() => {
    try {
      speechSynthesis.cancel();
    } catch {}
  }, []);

  return { canListen, voice, voiceIsRomanian, listen, stopListening, speak, stopSpeaking };
}

/** Microphone loudness 0..1, sampled from an AnalyserNode while active. */
export function useMicLevel(active: boolean) {
  const level = useRef(0);
  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !navigator.mediaDevices) return;
    let ctx: AudioContext | null = null;
    let stream: MediaStream | null = null;
    let raf = 0;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        ctx = new AudioContext();
        const src = ctx.createMediaStreamSource(s);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const v = (data[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / data.length);
          level.current = Math.min(1, rms * 4);
          raf = requestAnimationFrame(tick);
        };
        tick();
      })
      .catch(() => {
        // No mic permission: the orb simply idles while listening.
      });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      ctx?.close().catch(() => {});
      level.current = 0;
    };
  }, [active]);
  return level;
}
