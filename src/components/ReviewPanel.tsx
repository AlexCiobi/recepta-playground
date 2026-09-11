"use client";

import { useState } from "react";
import { api, ApiError, type Sandbox } from "@/lib/api";

const EXAMPLES: Record<string, { rating: number; body: string }[]> = {
  "template-clinica": [
    { rating: 5, body: "Dr. Pop m-a scăpat de durere în 20 de minute. Recepția super amabilă." },
    { rating: 2, body: "Am așteptat 40 de minute peste ora programării și nimeni nu mi-a spus nimic." },
    { rating: 4, body: "Tratament bun, dar parcarea a fost ocupată și am întârziat." },
  ],
  "template-salon": [
    { rating: 5, body: "Ioana a înțeles exact ce vreau la balayage. Revin sigur." },
    { rating: 1, body: "Mi-au ars părul la decolorare și nimeni nu și-a cerut scuze." },
    { rating: 3, body: "Tunsoarea ok, dar 30 de minute întârziere fără să mă anunțe." },
  ],
  "template-restaurant": [
    { rating: 5, body: "Cea mai bună ciorbă din centru. Masa la fereastră, așa cum am cerut." },
    { rating: 2, body: "Rezervasem pentru 20:00 și am primit masa la 20:40. Mâncarea rece." },
    { rating: 4, body: "Foarte bun, un pic gălăgios vineri seara." },
  ],
  "template-service": [
    { rating: 5, body: "Revizie rapidă, mi-au arătat piesele schimbate. Corecți." },
    { rating: 2, body: "Mi-au spus 2 ore și a durat toată ziua. Nimeni nu m-a sunat." },
    { rating: 4, body: "Treabă bună, prețul un pic peste estimare." },
  ],
};

export default function ReviewPanel({ sandboxKey, sandbox }: { sandboxKey: string; sandbox: Sandbox }) {
  const [rating, setRating] = useState(5);
  const [author, setAuthor] = useState("");
  const [body, setBody] = useState("");
  const [reply, setReply] = useState<{ text: string; needs_human: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!body.trim() || busy) return;
    setBusy(true);
    setError(null);
    setReply(null);
    try {
      setReply(await api.review(sandboxKey, rating, author.trim() || null, body.trim()));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "N-am putut genera răspunsul. Reîncearcă.");
    } finally {
      setBusy(false);
    }
  }

  const examples = EXAMPLES[sandbox.template] ?? [];

  return (
    <div className="grid max-w-[900px] gap-8 lg:grid-cols-2">
      <div>
        <p className="text-[var(--text-dim)]">
          Lipește o recenzie de pe Google, ca și cum ar fi despre {sandbox.name}. Răspunsul e scris din aceeași bază de
          cunoștințe ca tot ce spune recepționerul — deci nu se contrazice cu el.
        </p>

        <div className="mt-5 flex items-center gap-1" role="radiogroup" aria-label="Stele">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} stele`}
              onClick={() => setRating(n)}
              className="text-2xl leading-none transition-transform hover:scale-110"
              style={{ color: n <= rating ? "var(--amber)" : "var(--text-xdim)" }}
            >
              ★
            </button>
          ))}
          <span className="ml-2 text-sm text-[var(--text-dim)]">{rating} din 5</span>
        </div>

        <input
          className="field mt-4"
          placeholder="Numele recenzentului (opțional)"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
        />
        <textarea
          className="field mt-3 min-h-[120px] resize-y"
          placeholder="Textul recenziei…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className="btn btn-primary" type="button" onClick={submit} disabled={busy || !body.trim()}>
            {busy ? "Scrie răspunsul…" : "Scrie răspunsul"}
          </button>
          {examples.map((ex, i) => (
            <button
              key={i}
              type="button"
              className="btn btn-ghost !py-1.5 !text-sm"
              onClick={() => {
                setRating(ex.rating);
                setBody(ex.body);
                setReply(null);
              }}
            >
              exemplu {ex.rating}★
            </button>
          ))}
        </div>
        {error && <p className="mt-3 text-sm text-[var(--rose)]">{error}</p>}
      </div>

      <div>
        {reply ? (
          <div className="rise rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <p className="text-sm text-[var(--text-dim)]">Răspunsul {sandbox.name}</p>
            <p className="mt-2 leading-relaxed">{reply.text}</p>
            <p
              className="mt-4 inline-block rounded-full px-3 py-1 text-sm"
              style={{
                background: reply.needs_human ? "rgba(245,181,68,0.14)" : "rgba(34,197,94,0.14)",
                color: reply.needs_human ? "var(--amber)" : "var(--emerald)",
              }}
            >
              {reply.needs_human
                ? "Ciornă — sub 4 stele nu se publică fără un om"
                : "S-ar publica automat, dacă patronul a pornit opțiunea"}
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] p-5 text-sm text-[var(--text-dim)]">
            Răspunsul apare aici. Regula e în cod, nu în prompt: la 3 stele sau mai puțin, ciorna așteaptă un om — un
            răspuns fluent scris de o mașină e cel mai rău lucru pe care îl poate primi un client supărat.
          </div>
        )}
      </div>
    </div>
  );
}
