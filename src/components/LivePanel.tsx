"use client";

import type { Sandbox, State } from "@/lib/api";
import { CHANNEL_LABEL, fmtDay, fmtDayKey, fmtTime } from "@/lib/format";

/**
 * The business's side of the glass: the diary and what the customer was sent.
 * Every row here is read back from the database — it is the proof.
 */
export default function LivePanel({ state, sandbox }: { state: State | null; sandbox: Sandbox }) {
  const tz = sandbox.timezone;
  const appointments = state?.appointments ?? [];
  const messages = state?.messages ?? [];
  const pending = state?.pending ?? [];

  const byDay = new Map<string, typeof appointments>();
  for (const a of appointments) {
    const k = fmtDayKey(a.starts_at, tz);
    byDay.set(k, [...(byDay.get(k) ?? []), a]);
  }

  return (
    <div className="flex h-full flex-col gap-8 px-5 py-5 md:sticky md:top-0 md:max-h-dvh md:overflow-y-auto scroll-thin">
      <p className="hidden text-sm text-[var(--text-xdim)] md:block">
        Ce se întâmplă în spate — citit din baza de date la fiecare 3 secunde.
      </p>

      <section>
        <h2 className="font-heading text-lg font-semibold">Agenda</h2>
        {appointments.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--text-dim)]">
            Goală. Cere o programare prin telefon sau chat și o vezi apărând aici.
          </p>
        ) : (
          <div className="mt-3 space-y-4">
            {[...byDay.entries()].map(([k, list]) => (
              <div key={k}>
                <p className="text-sm font-medium text-[var(--text-dim)]">{fmtDay(list[0].starts_at, tz)}</p>
                <ul className="mt-1.5 space-y-1.5">
                  {list.map((a) => {
                    const cancelled = a.status !== "confirmed";
                    return (
                      <li
                        key={a.id}
                        className="rise flex gap-3 rounded-xl border px-3 py-2"
                        style={{
                          borderColor: cancelled ? "var(--border)" : "rgba(34,197,94,0.35)",
                          background: cancelled ? "transparent" : "rgba(34,197,94,0.07)",
                          opacity: cancelled ? 0.6 : 1,
                        }}
                      >
                        <span className="font-heading w-[3.2rem] shrink-0 text-base font-semibold tabular-nums">
                          {fmtTime(a.starts_at, tz)}
                        </span>
                        <div className="min-w-0 text-sm leading-snug">
                          <p className={cancelled ? "line-through" : ""}>
                            {a.service ?? "Programare"}
                            {a.staff ? ` · ${a.staff}` : ""}
                          </p>
                          <p className="text-[var(--text-dim)]">
                            {a.contact_name ?? "fără nume"}
                            {a.contact_phone ? ` · ${a.contact_phone}` : " · fără număr"}
                            {a.source_channel ? ` · prin ${CHANNEL_LABEL[a.source_channel]}` : ""}
                            {cancelled ? " · anulată" : ""}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="font-heading text-lg font-semibold">Ce a primit clientul</h2>
        {messages.length === 0 && pending.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--text-dim)]">
            Nimic încă. După o programare, confirmarea pleacă singură și apare aici.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {messages.map((m) => (
              <li key={m.id} className="rise">
                <p className="mb-1 text-xs text-[var(--text-xdim)]">
                  {m.channel === "none"
                    ? "N-a putut pleca — clientul n-a lăsat număr sau email"
                    : `${CHANNEL_LABEL[m.channel]} către ${m.to_phone ?? "client"} · ${fmtTime(m.sent_at, tz)}`}
                </p>
                <div className={`wa ${m.channel === "none" ? "wa-none" : ""}`}>{m.text}</div>
              </li>
            ))}
            {pending.map((p) => (
              <li key={p.id} className="rise text-sm text-[var(--text-dim)]">
                <span className="mr-1.5" aria-hidden>
                  ⏰
                </span>
                Reamintire programată pentru {fmtDay(p.due_at, tz).toLowerCase()}, {fmtTime(p.due_at, tz)}
                {p.starts_at ? ` — pentru vizita de la ${fmtTime(p.starts_at, tz)}` : ""}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-auto text-sm text-[var(--text-xdim)]">
        <p>
          Apelul simulat vine de pe {sandbox.caller_phone}. Pe chat, recepționerul cere numărul înainte să confirme —
          altfel n-ar avea unde trimite confirmarea.
        </p>
      </section>
    </div>
  );
}
