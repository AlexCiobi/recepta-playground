/**
 * Has the caller finished, or are they still going?
 *
 * The browser only tells us that sound stopped. Whether the *sentence* has
 * stopped is in the words: "vreau un detartraj luni" is done, "vreau un
 * detartraj și" is not, and "stați să mă gândesc" is a request to wait. This
 * decides how long a silence must last before the utterance is sent.
 *
 * Deliberately a word-list, not a model call: it runs on every recognition
 * result, and a round trip here would add the very latency it is meant to
 * remove. It errs toward "unfinished" — waiting a few seconds too long is
 * annoying; cutting somebody off is rude.
 */

/** Strip diacritics, case and trailing punctuation; collapse whitespace. */
export function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[.,;:!?…\-–—]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Explicit requests for a moment. Matched at the end of the transcript. */
const STALLS = [
  /\bsta(ti|i)( putin| un pic| o secunda| o clipa| un moment| sa ma gandesc| sa vad| sa ma uit| sa verific| sa intreb)?$/,
  /\b(ma gandesc|sa ma gandesc|un moment|o clipa|o secunda|imediat|sa vad|sa ma uit|sa verific|sa intreb|sa caut)$/,
  /\bnu stiu( exact| inca| sigur)?$/,
];

/** Hesitation noises and filler words. */
const FILLERS = [
  /\b(a{2,}|i{2,}|e{2,}|u{2,}|o+h+|hm+|mm+|ah+|eh+|uh+|um+)$/,
  /\b(deci|pai|adica|gen|si anume|cum sa zic|cum se spune|cum sa spun|chestia|treaba|in fine|ma rog)$/,
];

/**
 * Words that cannot end a Romanian sentence: something has to follow.
 * Days of the week are absent on purpose — "luni" is a complete answer.
 */
const NEEDS_CONTINUATION = new Set([
  // conjunctions
  "si", "sau", "dar", "insa", "ca", "sa", "daca", "cand", "unde", "care", "cum", "fiindca", "pentru", "deoarece", "ori", "iar",
  // prepositions
  "la", "pe", "cu", "de", "din", "in", "spre", "despre", "fara", "intre", "dupa", "inainte", "pana", "catre", "prin", "peste", "sub", "langa",
  // articles, determiners, quantifiers
  "un", "o", "niste", "vreo", "vreun", "cam", "aproximativ", "mai", "foarte", "cel", "cea", "cei", "cele", "acest", "aceasta", "acel", "acea",
  // things that announce a value
  "ora", "ziua", "data", "numarul", "numele", "pentru", "doamna", "domnul", "doctor", "doctorul", "doamna doctor",
  // verbs that take a complement
  "vreau", "as vrea", "doresc", "as dori", "am nevoie", "pot", "as putea", "trebuie", "prefer", "este", "e", "sunt", "am", "avem", "aveti", "imi", "mi",
]);

/** Endings that close a sentence even after a hesitation earlier on. */
const CLOSERS = /\b(va rog|multumesc|mersi|te rog|gata|asta e tot|atat|da|nu|ok|okay|bine|perfect|sigur)$/;

export function looksUnfinished(text: string): boolean {
  const t = normalise(text);
  if (!t) return false;
  if (/\?$/.test(text.trim())) return false;
  if (CLOSERS.test(t)) return false;
  if (STALLS.some((re) => re.test(t))) return true;
  if (FILLERS.some((re) => re.test(t))) return true;

  const words = t.split(" ");
  const last = words[words.length - 1];
  const lastTwo = words.slice(-2).join(" ");
  return NEEDS_CONTINUATION.has(lastTwo) || NEEDS_CONTINUATION.has(last);
}
