"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, streamMessage, type Sandbox } from "@/lib/api";
import { sessionId } from "@/lib/session";
import { TOOL_LABEL } from "@/lib/format";

type Turn = { id: number; role: "user" | "agent"; text: string; tools?: string[]; escalated?: boolean };

const SUGGESTIONS: Record<string, string[]> = {
  "template-clinica": ["Cât costă un detartraj?", "Vreau o programare mâine după 16", "Vindeți anvelope de iarnă?"],
  "template-salon": ["Cât durează un balayage?", "Vreau tuns sâmbătă dimineață, cu Raluca", "Faceți și manichiură?"],
  "template-restaurant": ["O masă de 4, vineri la 20", "Aveți meniu vegetarian?", "Puteți să-mi reparați mașina?"],
  "template-service": ["Îmi scârțâie frânele, când pot veni?", "Cât costă o revizie?", "Faceți și tuns?"],
};

let counter = 0;

export default function ChatPanel({
  sandboxKey,
  sandbox,
  onActivity,
  onLimit,
}: {
  sandboxKey: string;
  sandbox: Sandbox;
  onActivity: () => void;
  onLimit: () => void;
}) {
  const [turns, setTurns] = useState<Turn[]>(() =>
    sandbox.greeting ? [{ id: counter++, role: "agent", text: sandbox.greeting }] : [],
  );
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [turns, busy]);

  async function send(message: string) {
    const clean = message.trim();
    if (!clean || busy) return;
    setError(null);
    setText("");
    setTurns((t) => [...t, { id: counter++, role: "user", text: clean }]);
    setBusy(true);
    try {
      // The reply is typed out as the model writes it — no fake typing effect,
      // and the diary panel refreshes the moment a tool runs.
      const agentId = counter++;
      let shown = "";
      const tools: string[] = [];
      const show = (partial: string) =>
        setTurns((t) =>
          t.some((x) => x.id === agentId)
            ? t.map((x) => (x.id === agentId ? { ...x, text: partial } : x))
            : [...t, { id: agentId, role: "agent", text: partial }],
        );
      const r = await streamMessage(sandboxKey, "web", sessionId("web"), clean, {
        onDelta: (d) => {
          shown += d;
          show(shown);
        },
        onTool: (name) => {
          tools.push(name);
          onActivity();
        },
      });
      setTurns((t) => {
        const final = { id: agentId, role: "agent" as const, text: r.text, tools: r.tools_used, escalated: r.escalated };
        return t.some((x) => x.id === agentId) ? t.map((x) => (x.id === agentId ? final : x)) : [...t, final];
      });
      if (r.tools_used.length) onActivity();
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) return onLimit();
      setError(e instanceof ApiError ? e.message : "Mesajul n-a ajuns. Reîncearcă.");
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  }

  const suggestions = SUGGESTIONS[sandbox.template] ?? [];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-[40dvh] flex-1 flex-col gap-2.5 overflow-y-auto pb-4 md:max-h-[calc(100dvh-220px)] scroll-thin">
        {turns.map((t) => (
          <div key={t.id} className={`rise flex flex-col ${t.role === "user" ? "items-end" : "items-start"}`}>
            <div className={`bubble ${t.role === "user" ? "bubble-user" : "bubble-agent"}`}>{t.text}</div>
            {t.tools && t.tools.length > 0 && (
              <p className="mt-1 px-2 text-xs text-[var(--emerald)]">
                {[...new Set(t.tools)].map((x) => TOOL_LABEL[x] ?? x).join(" · ")}
              </p>
            )}
            {t.escalated && <p className="mt-1 px-2 text-xs text-[var(--amber)]">a anunțat un om — patronul primește alertă</p>}
          </div>
        ))}
        {busy && !turns.some((t) => t.role === "agent" && t.text === "") && turns[turns.length - 1]?.role === "user" && (
          <div className="bubble bubble-agent dots" aria-label="Recepționerul scrie">
            <span /><span /><span />
          </div>
        )}
        <div ref={bottom} />
      </div>

      {turns.length <= 1 && suggestions.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {suggestions.map((s) => (
            <button key={s} type="button" className="btn btn-ghost !py-1.5 !text-sm" onClick={() => send(s)}>
              {s}
            </button>
          ))}
        </div>
      )}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input
          ref={input}
          className="field"
          placeholder="Scrie ca un client…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
          autoFocus
        />
        <button className="btn btn-primary" type="submit" disabled={busy || !text.trim()}>
          Trimite
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-[var(--rose)]">{error}</p>}
    </div>
  );
}
