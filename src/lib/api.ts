/** Typed client for the /playground routes of the Recepta API. */

export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type Template = {
  slug: string;
  name: string;
  address: string | null;
  phone: string | null;
  services: string[];
};

export type Service = {
  id: string;
  name: string;
  description: string | null;
  duration_min: number | null;
  price_display: string | null;
};

export type Sandbox = {
  name: string;
  phone: string | null;
  address: string | null;
  timezone: string;
  greeting: string | null;
  hours: Record<string, string>;
  services: Service[];
  staff: { id: string; name: string; role: string | null }[];
  faqs: { question: string; answer: string }[];
  template: string;
  caller_phone: string;
  expires_at: string;
  turns_used: number;
  turns_max: number;
};

export type Reply = { text: string; escalated: boolean; tools_used: string[] };

export type Appointment = {
  id: string;
  starts_at: string;
  ends_at: string;
  status: "confirmed" | "cancelled" | "completed" | "no_show";
  source_channel: "voice" | "whatsapp" | "web" | "manual" | null;
  contact_name: string | null;
  contact_phone: string | null;
  service: string | null;
  staff: string | null;
};

export type OutboundMessage = {
  id: string;
  channel: "whatsapp" | "sms" | "email" | "none";
  subject: string | null;
  text: string;
  sent_at: string;
  to_phone: string | null;
};

export type Pending = { id: string; type: string; due_at: string; starts_at: string | null };

export type State = { appointments: Appointment[]; messages: OutboundMessage[]; pending: Pending[] };

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") detail = body.detail;
    } catch {}
    throw new ApiError(res.status, detail);
  }
  return res.json();
}

export const api = {
  health: () => call<{ status: string }>("/health"),
  templates: () => call<{ templates: Template[] }>("/playground/templates"),
  createSandbox: (template: string, caller_phone: string | null) =>
    call<{ sandbox_key: string; expires_at: string }>("/playground/sandbox", {
      method: "POST",
      body: JSON.stringify({ template, caller_phone }),
    }),
  sandbox: (key: string) => call<Sandbox>(`/playground/${key}`),
  message: (key: string, channel: "web" | "voice", session: string, text: string) =>
    call<Reply>(`/playground/${key}/message`, {
      method: "POST",
      body: JSON.stringify({ channel, session, text }),
    }),
  review: (key: string, rating: number, author: string | null, body: string) =>
    call<{ text: string; needs_human: boolean }>(`/playground/${key}/review`, {
      method: "POST",
      body: JSON.stringify({ rating, author, body }),
    }),
  state: (key: string) => call<State>(`/playground/${key}/state`),
  reset: (key: string) => call<{ ok: true }>(`/playground/${key}/reset`, { method: "POST" }),
};
