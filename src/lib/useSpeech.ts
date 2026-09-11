"use client";

import { useCallback, useEffect, useRef, useState } from "react";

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

/** How long a pause ends an utterance. Long enough for a breath, not a sentence. */
const PAUSE_MS = 1200;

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
   * Endpointing is done here, not left to the browser. Safari in particular
   * keeps a phrase as an interim result and marks it final late or never, so
   * a caller who waits for `isFinal` waits for the rest of the call. Instead:
   * once something has been heard and then nothing for a beat, recognition
   * is stopped and the best transcript so far is what was said.
   */
  const listen = useCallback((onInterim?: (text: string) => void): Promise<string> => {
    const Ctor = recognitionCtor();
    if (!Ctor) return Promise.reject(new Error("unsupported"));
    return new Promise((resolve, reject) => {
      const r = new Ctor();
      recognition.current = r;
      r.lang = "ro-RO";
      r.continuous = false;
      r.interimResults = true;
      r.maxAlternatives = 1;
      let finalText = "";
      let interimText = "";
      let settled = false;
      let silence: ReturnType<typeof setTimeout> | null = null;

      const finish = (text: string) => {
        if (settled) return;
        settled = true;
        if (silence) clearTimeout(silence);
        clearTimeout(ceiling);
        resolve(text.trim());
      };
      const stop = () => {
        try {
          r.stop();
        } catch {}
        // If onend never comes (it happens), do not wait for it.
        setTimeout(() => finish(finalText || interimText), 700);
      };
      // Nobody talks for a full quarter minute in one breath; if we are still
      // here the recogniser is stuck, so hand back whatever we have.
      const ceiling = setTimeout(stop, 15_000);

      r.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) finalText += res[0].transcript;
          else interim += res[0].transcript;
        }
        if (interim) interimText = interim;
        onInterim?.(finalText || interimText);
        // Speech is happening: (re)arm the pause detector.
        if (silence) clearTimeout(silence);
        silence = setTimeout(stop, PAUSE_MS);
      };
      r.onerror = (e) => {
        if (settled) return;
        // "no-speech" and "aborted" are silences, not failures.
        if (e.error === "no-speech" || e.error === "aborted") finish(finalText || interimText);
        else {
          settled = true;
          clearTimeout(ceiling);
          reject(new Error(e.error));
        }
      };
      r.onend = () => finish(finalText || interimText);
      try {
        r.start();
      } catch (err) {
        settled = true;
        clearTimeout(ceiling);
        reject(err);
      }
    });
  }, []);

  const stopListening = useCallback(() => {
    try {
      recognition.current?.abort();
    } catch {}
    recognition.current = null;
  }, []);

  /** Speak, resolving when done. `onBoundary` fires per word where supported. */
  const speak = useCallback(
    (text: string, onBoundary?: () => void): Promise<void> => {
      if (typeof speechSynthesis === "undefined") return Promise.resolve();
      return new Promise((resolve) => {
        speechSynthesis.cancel();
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
