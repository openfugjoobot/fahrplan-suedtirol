import { describe, expect, it } from "vitest";
import type { CompanionEvent, CompanionEventKind } from "@/domain/companion";
import { companionText } from "../companionText";

function event(
  kind: CompanionEventKind,
  data: CompanionEvent["data"],
  legIndex = 1,
): CompanionEvent {
  return { key: `k-${kind}`, kind, legIndex, at: 0, data };
}

describe("companionText", () => {
  it("nennt nach einem Fussweg den Einstieg statt Umstieg", () => {
    const text = companionText(
      event("transfer", {
        stop: "Leifers, Schulen",
        nextLine: "116",
        nextTime: "17:30",
        nextPlatform: null,
        waitMin: 2,
        walk: 1,
      }),
      "de",
    );
    expect(text.title).toBe("Einstieg in Leifers, Schulen");
    expect(text.body).toBe("Nimm in 2 Min die Linie 116. Abfahrt 17:30.");
  });

  it("laesst den Steig weg, wenn keiner bekannt ist", () => {
    const text = companionText(
      event("transfer", {
        stop: "Leifers, Schulen",
        nextLine: "116",
        nextTime: "17:30",
        waitMin: 0,
        walk: 1,
      }),
      "de",
    );
    expect(text.body).toBe("Nimm die Linie 116. Abfahrt 17:30.");
    expect(text.body).not.toContain("Steig");
  });

  it("nennt bei Verspaetung die neue und die alte Abfahrt", () => {
    const text = companionText(
      event("delay", {
        line: "116",
        stop: "Leifers, Schulen",
        delayMin: 5,
        time: "17:30",
      }),
      "de",
    );
    expect(text.title).toBe("+5 Min: Linie 116");
    expect(text.body).toBe("Abfahrt in Leifers, Schulen erst um 17:30 statt 17:25.");
  });

  it("kuendigt nach einem Fussweg den Einstieg an", () => {
    const text = companionText(
      event("transfer-soon", {
        line: "116",
        stop: "Leifers, Schulen",
        minutes: 5,
        time: "17:30",
        platform: null,
        fromWalk: 1,
      }),
      "de",
    );
    expect(text.title).toBe("Einstieg in 5 Min: Linie 116");
    expect(text.body).toBe("Steig in Leifers, Schulen ein. Abfahrt 17:30.");
  });
});
