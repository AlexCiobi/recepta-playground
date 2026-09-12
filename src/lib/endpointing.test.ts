import { describe, expect, it } from "vitest";
import { looksUnfinished } from "./endpointing";

const done = [
  "Vreau o programare mâine",
  "Vreau un detartraj luni la zece",
  "La ora patru, vă rog",
  "Luni",
  "Aveți loc mâine după-amiază?",
  "Da",
  "Mă numesc Ana Popescu",
  "Cât costă un detartraj",
  "Anulați-mi programarea de mâine, mulțumesc",
  "0733 999 888",
];

const unfinished = [
  "Vreau o programare pentru",
  "Vreau un detartraj și",
  "Stați să mă gândesc",
  "Stați puțin",
  "ăăăă",
  "ohhhh",
  "hmm",
  "deci",
  "Aș vrea o",
  "Mâine la",
  "Aș dori un detartraj cu doamna doctor",
  "Nu știu exact",
  "păi",
  "Vreau",
];

describe("looksUnfinished", () => {
  it.each(done)("complete: %s", (s) => expect(looksUnfinished(s)).toBe(false));
  it.each(unfinished)("unfinished: %s", (s) => expect(looksUnfinished(s)).toBe(true));
  it("treats a question mark as the end even after a filler", () => {
    expect(looksUnfinished("deci, aveți loc?")).toBe(false);
  });
});
