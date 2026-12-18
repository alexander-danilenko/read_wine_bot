import { describe, expect, it } from "vitest";
import { translator } from "./i18n";
import en from "./locales/en.json";
import uk from "./locales/uk.json";

// placeholders lists the {name} placeholders of every text, sorted, by key.
function placeholders(texts: Record<string, string>): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(texts).map(([key, text]) => [key, [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? "").sort()]),
  );
}

describe("locales", () => {
  // The type check finds a key uk.json lacks; this also finds one only uk.json has.
  it("have the same keys", () => {
    expect(Object.keys(uk).sort()).toEqual(Object.keys(en).sort());
  });

  it("use the same placeholders in every text", () => {
    expect(placeholders(uk)).toEqual(placeholders(en));
  });
});

describe("translator", () => {
  it("fills in placeholders, and leaves a missing one empty", () => {
    const t = translator("en");
    expect(t("review.rerollLabel", { name: "Ann" })).toContain("Ann");
    expect(t("review.rerollLabel")).not.toContain("{name}");
  });
});
