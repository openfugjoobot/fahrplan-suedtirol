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
    expect(text.body).toBe("Nimm in 2 Min: Linie 116. Abfahrt 17:30.");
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
    expect(text.body).toBe("Nimm Linie 116. Abfahrt 17:30.");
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

  /*
    Zuege sind keine „Linie": die Meldung nennt Gattung und Nummer. Vorher
    stand dort die nackte Nummer („Linie 23004"), obwohl der Zug ein R ist
    (gemeldet 20.12.).
  */
  it("nennt beim Zug die Gattung vor der Nummer", () => {
    const text = companionText(
      event("board-now", {
        line: "23004",
        symbol: "REG",
        product: "Regionalzug",
        mot: "0",
        stop: "Tramin, Bahnhof",
        time: "12:31",
        platform: "3",
      }),
      "de",
    );
    expect(text.title).toBe("Zug R 23004 fährt jetzt");
    expect(text.body).toBe("Steig jetzt in Tramin, Bahnhof ein. Abfahrt 12:31, Steig 3.");
  });

  it("leitet die Gattung aus dem Produkt ab, wenn das Symbol fehlt", () => {
    const text = companionText(
      event("board-soon", {
        line: "23004",
        product: "Regionalzug",
        mot: "0",
        minutes: 5,
        stop: "Tramin, Bahnhof",
        time: "12:31",
        platform: "3",
      }),
      "de",
    );
    expect(text.title).toBe("In 5 Min: Zug R 23004");
  });

  it("setzt das Zugkuerzel nicht doppelt", () => {
    const text = companionText(
      event("boarded", {
        line: "R 17149",
        symbol: "REG",
        product: "Regionalzug",
        mot: "0",
        stop: "Meran",
      }),
      "de",
    );
    expect(text.title).toBe("Eingestiegen: Zug R 17149");
  });

  it("spricht beim Zug auch auf Italienisch und Englisch von Zug/Treno", () => {
    const data = {
      line: "23004",
      symbol: "REG",
      product: "Regionalzug",
      mot: "0",
      stop: "Tramin",
      minutes: 5,
      time: "12:31",
    };
    expect(companionText(event("board-soon", data), "en").title).toBe(
      "In 5 min: Train R 23004",
    );
    expect(companionText(event("board-soon", data), "it").title).toBe(
      "Tra 5 min: Treno R 23004",
    );
  });
});
