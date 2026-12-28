import { describe, expect, it } from "vitest";
import { bearerToken, secretMatches } from "../bearer";

/*
  Eine Stelle für alle Routen: Push-Dispatch, Begleiter-Dispatch und die
  Geräte-Route. Vorher las jede sie anders, und `bearer` klein geschrieben
  ging an zwei Routen, an der dritten nicht.
*/
describe("bearerToken", () => {
  it("liest das Token", () => {
    expect(bearerToken("Bearer geheim")).toBe("geheim");
  });

  it("ist beim Schema unempfindlich gegen Gross-/Kleinschreibung", () => {
    // RFC 6750: das Schema ist case-insensitiv.
    expect(bearerToken("bearer geheim")).toBe("geheim");
    expect(bearerToken("BEARER geheim")).toBe("geheim");
  });

  it("gibt null zurück, wenn nichts Brauchbares da ist", () => {
    expect(bearerToken(null)).toBeNull();
    expect(bearerToken("")).toBeNull();
    expect(bearerToken("Basic abc")).toBeNull();
    expect(bearerToken("Bearer")).toBeNull();
    expect(bearerToken("Bearer   ")).toBeNull();
  });

  it("schneidet das Token nicht an Leerzeichen ab", () => {
    // Der alte Parser schnitt nach `Bearer ` und behielt den Rest.
    expect(bearerToken("Bearer a b")).toBe("a b");
  });
});

describe("secretMatches", () => {
  it("akzeptiert nur das richtige Geheimnis", () => {
    expect(secretMatches("Bearer geheim", "geheim")).toBe(true);
    expect(secretMatches("Bearer falsch", "geheim")).toBe(false);
  });

  it("scheitert nicht an unterschiedlicher Länge", () => {
    // timingSafeEqual wirft bei ungleicher Länge — die Prüfung davor fängt das.
    expect(secretMatches("Bearer geheim", "viel-laengeres-geheimnis")).toBe(false);
  });

  it("vergleicht nicht bei fehlendem Header", () => {
    expect(secretMatches(null, "geheim")).toBe(false);
  });
});
