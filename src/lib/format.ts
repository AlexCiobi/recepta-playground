/** Times are shown in the business's own zone, never the viewer's. */

export function fmtTime(iso: string, tz: string) {
  return new Intl.DateTimeFormat("ro-RO", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(
    new Date(iso),
  );
}

export function fmtDay(iso: string, tz: string) {
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const key = (x: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(x);
  if (key(d) === key(today)) return "Azi";
  if (key(d) === key(tomorrow)) return "Mâine";
  const s = new Intl.DateTimeFormat("ro-RO", { weekday: "long", day: "numeric", month: "long", timeZone: tz }).format(d);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function fmtDayKey(iso: string, tz: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso));
}

export function hoursLeft(iso: string) {
  return Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 3600000));
}

export const CHANNEL_LABEL: Record<string, string> = {
  voice: "telefon",
  whatsapp: "WhatsApp",
  web: "chat pe site",
  manual: "manual",
  sms: "SMS",
  email: "email",
  none: "netrimis",
};

export const TOOL_LABEL: Record<string, string> = {
  find_available_slots: "a verificat agenda",
  book_appointment: "a scris programarea",
  cancel_appointment: "a anulat programarea",
  escalate_to_human: "a chemat un coleg",
  search_knowledge: "a căutat în documente",
};
