"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError, type Sandbox, type State } from "@/lib/api";
import { getSandboxKey, rotateSessions, setSandboxKey } from "@/lib/session";
import { hoursLeft } from "@/lib/format";
import ChatPanel from "./ChatPanel";
import VoicePanel from "./VoicePanel";
import ReviewPanel from "./ReviewPanel";
import LivePanel from "./LivePanel";

type Tab = "voice" | "chat" | "review";

const TABS: { id: Tab; label: string }[] = [
  { id: "voice", label: "Sună" },
  { id: "chat", label: "Scrie" },
  { id: "review", label: "Recenzie" },
];

export default function Demo() {
  const router = useRouter();
  const [key] = useState<string | null>(() => (typeof window === "undefined" ? null : getSandboxKey()));
  const [sandbox, setSandbox] = useState<Sandbox | null>(null);
  const [state, setState] = useState<State | null>(null);
  const [tab, setTab] = useState<Tab>("chat");
  const [gone, setGone] = useState<string | null>(null);
  const [exhausted, setExhausted] = useState(false);
  const [showLive, setShowLive] = useState(false);

  useEffect(() => {
    const k = key;
    if (!k) {
      router.replace("/");
      return;
    }
    api
      .sandbox(k)
      .then((s) => {
        setSandbox(s);
        if (s.turns_used >= s.turns_max) setExhausted(true);
      })
      .catch((e) => setGone(e instanceof ApiError ? e.message : "Nu am putut încărca demo-ul."));
  }, [router, key]);

  const refresh = useCallback(() => {
    if (!key) return;
    api
      .state(key)
      .then(setState)
      .catch((e) => {
        if (e instanceof ApiError && e.status === 404) setGone(e.message);
      });
  }, [key]);

  useEffect(() => {
    if (!key) return;
    refresh();
    // Every three seconds is also what keeps the free-plan API awake for as
    // long as somebody has the demo open.
    const t = setInterval(refresh, 3000);
    return () => clearInterval(t);
  }, [key, refresh]);


  function onLimit() {
    setExhausted(true);
  }

  async function reset() {
    if (!key) return;
    await api.reset(key);
    rotateSessions();
    // A hard reload is the honest reset: every panel starts empty.
    window.location.reload();
  }

  function changeNiche() {
    setSandboxKey(null);
    rotateSessions();
    router.push("/");
  }

  if (gone) {
    return (
      <main className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <h1 className="font-heading text-3xl font-semibold">Demo-ul acesta a expirat</h1>
          <p className="mt-3 text-[var(--text-dim)]">{gone}</p>
          <button className="btn btn-primary mt-6" onClick={changeNiche} type="button">
            Pornește unul nou
          </button>
        </div>
      </main>
    );
  }

  if (!key || !sandbox) {
    return (
      <main className="grid min-h-dvh place-items-center text-[var(--text-dim)]">
        Se deschide recepția…
      </main>
    );
  }

  const live = <LivePanel state={state} sandbox={sandbox} />;
  const pendingCount = (state?.appointments.filter((a) => a.status === "confirmed").length ?? 0) + (state?.messages.length ?? 0);

  return (
    <main className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--border)] px-4 py-3 md:px-6">
        <Link href="/" className="font-heading font-semibold text-[var(--brand-light)]">
          Receptio
        </Link>
        <span className="text-[var(--text-xdim)]">/</span>
        <span className="font-heading font-semibold">{sandbox.name}</span>
        <span className="text-sm text-[var(--text-xdim)]">expiră în {hoursLeft(sandbox.expires_at)} h</span>
        <div className="ml-auto flex gap-2">
          <button className="btn btn-ghost !py-1.5 !text-sm" onClick={reset} type="button">
            Începe din nou
          </button>
          <button className="btn btn-ghost !py-1.5 !text-sm" onClick={changeNiche} type="button">
            Schimbă nișa
          </button>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
        <section className="flex min-h-0 min-w-0 flex-col px-4 py-4 md:px-8">
          <div className="flex items-center justify-between gap-3">
          <nav className="flex gap-1 rounded-full bg-[var(--surface)] p-1" aria-label="Canal">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                aria-current={tab === t.id ? "page" : undefined}
                className="rounded-full px-4 py-1.5 text-sm font-medium transition-colors"
                style={{
                  background: tab === t.id ? "var(--brand)" : "transparent",
                  color: tab === t.id ? "#fff" : "var(--text-dim)",
                }}
              >
                {t.label}
              </button>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => setShowLive(true)}
            className="btn btn-ghost shrink-0 whitespace-nowrap !py-1.5 !text-sm md:hidden"
          >
            În spate
            {pendingCount > 0 && (
              <span className="rounded-full bg-[var(--brand)] px-2 text-xs text-white">{pendingCount}</span>
            )}
          </button>
          </div>

          {exhausted ? (
            <div className="mt-10 max-w-[44ch] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
              <h2 className="font-heading text-xl font-semibold">Ai epuizat mesajele acestui demo</h2>
              <p className="mt-2 text-[var(--text-dim)]">
                Suficient ca să-ți faci o părere. Hai să vorbim despre recepționerul afacerii tale.
              </p>
              <a className="btn btn-primary mt-5" href="https://receptio.ro/contact">
                Scrie-ne
              </a>
            </div>
          ) : (
            <div className="mt-4 flex min-h-0 w-full max-w-[760px] flex-1 flex-col">
              {/* All three stay mounted: switching tabs must not lose a conversation. */}
              <div hidden={tab !== "chat"} className="flex min-h-0 flex-1 flex-col">
                <ChatPanel sandboxKey={key} sandbox={sandbox} onActivity={refresh} onLimit={onLimit} />
              </div>
              <div hidden={tab !== "voice"} className="flex min-h-0 flex-1 flex-col">
                <VoicePanel sandboxKey={key} sandbox={sandbox} onActivity={refresh} onLimit={onLimit} active={tab === "voice"} />
              </div>
              <div hidden={tab !== "review"}>
                <ReviewPanel sandboxKey={key} sandbox={sandbox} />
              </div>
            </div>
          )}
        </section>

        {/* Desktop: the back office stays in view. */}
        <aside className="hidden border-l border-[var(--border)] bg-[var(--bg-deep)] md:block">{live}</aside>
      </div>

      {showLive && (
        <div className="fixed inset-0 z-30 flex flex-col bg-[var(--bg-deep)] md:hidden">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
            <span className="font-heading font-semibold">Ce se întâmplă în spate</span>
            <button className="btn btn-ghost !py-1 !text-sm" onClick={() => setShowLive(false)} type="button">
              Închide
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{live}</div>
        </div>
      )}
    </main>
  );
}
