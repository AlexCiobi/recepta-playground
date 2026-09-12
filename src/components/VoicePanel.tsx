"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, streamMessage, type Sandbox } from "@/lib/api";
import { sessionId } from "@/lib/session";
import { TOOL_LABEL } from "@/lib/format";
import { useMicLevel, useSpeech } from "@/lib/useSpeech";
import { looksUnfinished } from "@/lib/endpointing";
import Orb, { type OrbMode } from "./Orb";

type Line = { id: number; who: "you" | "agent"; text: string; tools?: string[] };

let counter = 0;

/** What a receptionist says while she looks something up. Spoken the moment
 *  the model decides to use a tool, so the wait has a voice. */
const BRIDGE: Record<string, string> = {
  find_available_slots: "O clipă, verific agenda.",
  book_appointment: "Un moment, notez programarea.",
  cancel_appointment: "Un moment, anulez programarea.",
  search_knowledge: "O clipă, verific.",
  escalate_to_human: "O clipă.",
};

const ABBREVIATION = /\b(dr|dna|dl|str|nr|bd|bld|ex|etc|aprox|tel|sec|min|ora)\.$/i;

/** Split off complete sentences from a growing buffer; return [ready, rest]. */
function takeSentences(buffer: string): [string[], string] {
  const out: string[] = [];
  let rest = buffer;
  // A sentence ends at . ! ? or : followed by whitespace, or at a newline.
  // Numbers like "9:30" and "12.09" keep their punctuation.
  const re = /[.!?:](?=\s)|\n/g;
  let m: RegExpExecArray | null;
  let cut = 0;
  while ((m = re.exec(buffer))) {
    const end = m.index + 1;
    const piece = buffer.slice(cut, end).trim();
    // "cu Dr. Pop" is one sentence; so is "Str. Florilor nr. 12".
    if (ABBREVIATION.test(piece)) continue;
    if (piece.length >= 12) {
      out.push(piece);
      cut = end;
    }
  }
  rest = buffer.slice(cut);
  return [out, rest];
}

const STATUS: Record<OrbMode, string> = {
  idle: "Apasă pentru a suna",
  listening: "Te ascult…",
  thinking: "…",
  speaking: "",
};

/**
 * A call, in the browser. The receptionist greets, listens for one utterance,
 * answers through the same brain as the phone channel, speaks it, and listens
 * again — until the visitor hangs up.
 */
export default function VoicePanel({
  sandboxKey,
  sandbox,
  onActivity,
  onLimit,
  active,
}: {
  sandboxKey: string;
  sandbox: Sandbox;
  onActivity: () => void;
  onLimit: () => void;
  /** False when another tab is showing; the call ends rather than talk to nobody. */
  active: boolean;
}) {
  const speech = useSpeech();
  const [mode, setMode] = useState<OrbMode>("idle");
  const [inCall, setInCall] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [interim, setInterim] = useState("");
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const level = useMicLevel(mode === "listening");
  const pulse = useRef(0);
  const alive = useRef(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [lines, interim]);

  // Hang up when the tab changes or the component goes away.
  useEffect(() => {
    if (active) return;
    // Only the external systems are touched here; the loop notices `alive`
    // and puts the UI back to idle itself.
    alive.current = false;
    speech.stopListening();
    speech.stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const say = useCallback(
    async (text: string, tools?: string[]) => {
      setLines((l) => [...l, { id: counter++, who: "agent", text, tools }]);
      setMode("speaking");
      await speech.speak(text, () => {
        pulse.current++;
      });
    },
    [speech],
  );

  const ask = useCallback(
    async (text: string) => {
      setLines((l) => [...l, { id: counter++, who: "you", text }]);
      setMode("thinking");
      const agentId = counter++;
      let shown = "";
      let buffer = "";
      let spoken = 0; // utterances started this turn
      const speaking: Promise<void>[] = [];

      const voice = (sentence: string) => {
        spoken++;
        setMode("speaking");
        speaking.push(speech.speak(sentence, () => { pulse.current++; }, true));
      };
      const show = (t: string, tools?: string[]) =>
        setLines((l) =>
          l.some((x) => x.id === agentId)
            ? l.map((x) => (x.id === agentId ? { ...x, text: t, tools: tools ?? x.tools } : x))
            : [...l, { id: agentId, who: "agent", text: t, tools }],
        );

      try {
        const r = await streamMessage(sandboxKey, "voice", sessionId("voice"), text, {
          onDelta: (delta) => {
            shown += delta;
            buffer += delta;
            show(shown);
            const [ready, rest] = takeSentences(buffer);
            buffer = rest;
            ready.forEach(voice);
          },
          onTool: (name) => {
            onActivity();
            // Anything the model said before the tool call is spoken as is;
            // if it said nothing, say what a person would.
            if (buffer.trim()) {
              voice(buffer.trim());
              buffer = "";
            } else if (spoken === 0) {
              voice(BRIDGE[name] ?? "O clipă.");
            }
          },
        });
        if (buffer.trim()) voice(buffer.trim());
        show(r.text || shown, r.tools_used);
        if (r.tools_used.length) onActivity();
        if (!alive.current) return;
        if (spoken === 0) voice(r.text);
        await Promise.all(speaking);
        return r;
      } catch (e) {
        if (e instanceof ApiError && e.status === 429) {
          alive.current = false;
          setInCall(false);
          setMode("idle");
          onLimit();
          return;
        }
        setError(e instanceof ApiError ? e.message : "Legătura a căzut. Încearcă din nou.");
        await say("Îmi pare rău, am o problemă tehnică. Vă rog să reveniți.");
      }
    },
    [sandboxKey, onActivity, onLimit, say, speech],
  );

  const ended = useCallback(() => {
    setInCall(false);
    setMode("idle");
    setInterim("");
  }, []);

  /** One listen → answer cycle, repeated while the call is alive. */
  const loop = useCallback(async () => {
    while (alive.current) {
      setMode("listening");
      setInterim("");
      let heard = "";
      try {
        heard = await speech.listen(setInterim);
      } catch {
        // Recognition failed outright (denied mic, network). Fall back to typing.
        setError("Nu pot folosi microfonul aici. Poți scrie mai jos ce ai spune.");
        setMode("idle");
        return;
      }
      setInterim("");
      if (!alive.current) break;
      if (!heard) continue; // silence; keep listening
      const r = await ask(heard);
      if (r?.escalated) {
        // A human was called; the receptionist said so. End politely.
        alive.current = false;
      }
    }
    ended();
  }, [speech, ask, ended]);

  async function start() {
    setError(null);
    setLines([]);
    alive.current = true;
    setInCall(true);
    await say(sandbox.greeting ?? `Bună ziua, ${sandbox.name}. Cu ce vă pot ajuta?`);
    if (!alive.current) return ended();
    if (speech.canListen) loop();
    else setMode("idle");
  }

  function hangUp() {
    alive.current = false;
    speech.stopListening();
    speech.stopSpeaking();
    setInCall(false);
    setMode("idle");
    setInterim("");
  }

  async function sendTyped() {
    const t = typed.trim();
    if (!t || mode === "thinking" || mode === "speaking") return;
    setTyped("");
    if (!inCall) {
      alive.current = true;
      setInCall(true);
    }
    speech.stopListening();
    await ask(t);
    if (!alive.current) return ended();
    if (speech.canListen) loop();
    else setMode("idle");
  }

  const status = mode === "speaking" ? "" : STATUS[mode];

  return (
    <div className="grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-start">
      <div className="flex flex-col items-center gap-3 lg:sticky lg:top-6">
        <Orb
          mode={mode}
          level={level}
          pulse={pulse}
          onClick={inCall ? hangUp : start}
          label={inCall ? "Închide apelul" : "Sună la recepție"}
        />
        <p className="h-6 text-sm text-[var(--text-dim)]">{inCall ? status : STATUS.idle}</p>
        {inCall ? (
          <button type="button" className="btn btn-ghost" onClick={hangUp}>
            Închide
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={start}>
            Sună la {sandbox.name}
          </button>
        )}
        {!speech.canListen && (
          <p className="max-w-[28ch] text-center text-xs text-[var(--text-xdim)]">
            Browserul tău nu recunoaște vorbirea. Recepționerul vorbește; tu scrii. Chrome sau Safari pentru apel complet.
          </p>
        )}
        {speech.canListen && !speech.voiceIsRomanian && (
          <p className="max-w-[28ch] text-center text-xs text-[var(--text-xdim)]">
            Dispozitivul n-are voce românească instalată; auzi un accent străin. La telefon, vocea e a noastră.
          </p>
        )}
      </div>

      <div className="flex min-h-0 min-w-0 flex-col">
        <div className="flex max-h-[50dvh] flex-1 flex-col gap-2.5 overflow-y-auto pb-3 lg:max-h-[calc(100dvh-260px)] scroll-thin">
          {lines.length === 0 && !inCall && (
            <p className="max-w-[44ch] text-[var(--text-dim)]">
              Apelul vine de pe {sandbox.caller_phone}. Spune ce ai spune la telefon: cere un preț, o programare, anulează
              ceva. Recepționerul răspunde cu vocea browserului tău; la telefonul real, cu a noastră.
            </p>
          )}
          {lines.map((l) => (
            <div key={l.id} className={`rise flex flex-col ${l.who === "you" ? "items-end" : "items-start"}`}>
              <div className={`bubble ${l.who === "you" ? "bubble-user" : "bubble-agent"}`}>{l.text}</div>
              {l.tools && l.tools.length > 0 && (
                <p className="mt-1 px-2 text-xs text-[var(--emerald)]">
                  {[...new Set(l.tools)].map((x) => TOOL_LABEL[x] ?? x).join(" · ")}
                </p>
              )}
            </div>
          ))}
          {interim && (
            <div className="flex flex-col items-end gap-1">
              <div className="bubble bubble-user opacity-60">{interim}</div>
              {looksUnfinished(interim) && (
                <p className="px-2 text-xs text-[var(--text-xdim)]">…te ascult, continuă</p>
              )}
            </div>
          )}
          <div ref={bottom} />
        </div>

        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            sendTyped();
          }}
        >
          <input
            className="field"
            placeholder={speech.canListen ? "…sau scrie ce ai spune" : "Scrie ce ai spune la telefon"}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            disabled={mode === "thinking" || mode === "speaking"}
          />
          <button className="btn btn-ghost" type="submit" disabled={!typed.trim() || mode === "thinking" || mode === "speaking"}>
            Spune
          </button>
        </form>
        {error && <p className="mt-2 text-sm text-[var(--rose)]">{error}</p>}
      </div>
    </div>
  );
}
