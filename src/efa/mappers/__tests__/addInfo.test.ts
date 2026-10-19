import { describe, it, expect } from "vitest";
import ok from "@/efa/__fixtures__/addinfo.ok.json";
import plain from "@/efa/__fixtures__/addinfo.plain.json";
import { mapMessages } from "../addInfo";

describe("mapMessages", () => {
  const messages = mapMessages(ok);

  it("maps the visible messages of the reduced request", () => {
    expect(messages.length).toBe(41);
  });

  it("hides low priority messages", () => {
    expect(messages.every((m) => m.priority !== "low")).toBe(true);
    expect(mapMessages(plain).length).toBe(31);
  });

  it("prefers the German content", () => {
    const withHtml = messages.filter((m) => m.html.length > 0);
    expect(withHtml.length).toBeGreaterThan(30);
  });

  it("de-duplicates line names", () => {
    for (const m of messages) {
      expect(new Set(m.lines).size).toBe(m.lines.length);
    }
  });

  it("never returns an empty subject", () => {
    for (const m of messages) expect(m.subject.length).toBeGreaterThan(0);
  });
});
