/** What the browser remembers: which sandbox is mine, and who I am inside it. */

const KEY = "recepta-playground-key";

export function getSandboxKey(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setSandboxKey(key: string | null) {
  try {
    if (key) localStorage.setItem(KEY, key);
    else localStorage.removeItem(KEY);
  } catch {}
}

/**
 * One session id per channel per sandbox, so the chat and the call are two
 * different conversations for the same visitor — as they would be in life.
 */
export function sessionId(channel: "web" | "voice"): string {
  const name = `recepta-playground-session-${channel}`;
  try {
    const existing = sessionStorage.getItem(name);
    if (existing) return existing;
    const fresh = `${channel}-${crypto.randomUUID()}`;
    sessionStorage.setItem(name, fresh);
    return fresh;
  } catch {
    return `${channel}-${Math.random().toString(36).slice(2)}${Date.now()}`;
  }
}

export function rotateSessions() {
  try {
    sessionStorage.removeItem("recepta-playground-session-web");
    sessionStorage.removeItem("recepta-playground-session-voice");
  } catch {}
}
