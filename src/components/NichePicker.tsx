"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, type Template } from "@/lib/api";
import { getSandboxKey, rotateSessions, setSandboxKey } from "@/lib/session";

/** What each niche is called on the card, and one thing worth trying. */
const NICHE: Record<string, { label: string; try: string }> = {
  "template-clinica": { label: "Clinică dentară", try: "„Cât costă un detartraj și când aveți loc?”" },
  "template-salon": { label: "Salon de înfrumusețare", try: "„Vreau balayage sâmbătă, cu Ioana.”" },
  "template-restaurant": { label: "Restaurant", try: "„O masă de patru, vineri seara, la fereastră.”" },
  "template-service": { label: "Service auto", try: "„Îmi scârțâie frânele, când pot veni?”" },
};

export default function NichePicker() {
  const router = useRouter();
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [waking, setWaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Read after hydration only, so the server and the first client render agree.
  const existing = useSyncExternalStore(
    () => () => {},
    () => !!getSandboxKey(),
    () => false,
  );

  useEffect(() => {
    // The API sleeps when idle and takes most of a minute to wake. Say so
    // rather than look broken.
    const slow = setTimeout(() => setWaking(true), 2500);
    api
      .templates()
      .then((r) => setTemplates(r.templates))
      .catch(() => setError("Nu am putut încărca demo-ul. Reîncearcă în câteva secunde."))
      .finally(() => {
        clearTimeout(slow);
        setWaking(false);
      });
    return () => clearTimeout(slow);
  }, []);

  async function start() {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.createSandbox(chosen, phone.trim() || null);
      setSandboxKey(r.sandbox_key);
      rotateSessions();
      router.push("/demo");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Ceva n-a mers. Reîncearcă.");
      setBusy(false);
    }
  }

  if (error && !templates) {
    return <p className="text-[var(--rose)]">{error}</p>;
  }

  if (!templates) {
    return (
      <p className="text-[var(--text-dim)]">
        {waking ? "Serviciul se trezește, durează până la un minut…" : "Se încarcă…"}
      </p>
    );
  }

  return (
    <div>
      {existing && (
        <button
          className="btn btn-ghost mb-6"
          onClick={() => router.push("/demo")}
          type="button"
        >
          Continuă demo-ul început
        </button>
      )}

      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Nișa afacerii">
        {templates.map((t) => {
          const n = NICHE[t.slug] ?? { label: t.name, try: "" };
          const active = chosen === t.slug;
          return (
            <button
              key={t.slug}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setChosen(t.slug)}
              className="rounded-2xl border p-5 text-left transition-colors"
              style={{
                background: active ? "rgba(124,58,237,0.16)" : "var(--surface)",
                borderColor: active ? "var(--brand-light)" : "var(--border)",
              }}
            >
              <span className="font-heading text-xl font-semibold">{n.label}</span>
              <p className="mt-1 text-[var(--text-dim)]">{t.name}</p>
              <p className="mt-3 text-sm text-[var(--text-xdim)]">{t.services.slice(0, 4).join(", ")}</p>
              {n.try && <p className="mt-3 text-sm text-[var(--brand-light)]">Încearcă: {n.try}</p>}
            </button>
          );
        })}
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="block">
          <span className="mb-2 block text-sm text-[var(--text-dim)]">
            Numărul tău de telefon, pentru apelul simulat (opțional)
          </span>
          <input
            className="field"
            inputMode="tel"
            placeholder="07xx xxx xxx"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <span className="mt-2 block text-xs text-[var(--text-xdim)]">
            Nu trimitem nimic pe el. Apare doar ca destinatar al confirmărilor, în panoul din dreapta.
          </span>
        </label>
        <button className="btn btn-primary h-[50px] px-6" disabled={!chosen || busy} onClick={start} type="button">
          {busy ? "Pregătim afacerea…" : "Pornește demo-ul"}
        </button>
      </div>
      {error && <p className="mt-4 text-[var(--rose)]">{error}</p>}
    </div>
  );
}
