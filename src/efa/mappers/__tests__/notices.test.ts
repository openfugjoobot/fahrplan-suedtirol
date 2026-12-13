import { describe, expect, it } from "vitest";
import tripInfos from "@/efa/__fixtures__/trip.infos.json";
import { mapNotices } from "../notices";

/**
 * Form aus einer echten EFA-Antwort (Ferrara/Braies, 2026-10-24): Meldungen
 * haengen an der betroffenen Fahrt und tragen Titel, Untertitel, HTML und Link.
 */
describe("mapNotices", () => {
  const echt = [
    {
      infoLinkText: "Linee 442 e 443",
      infoLinkURL: "http://example/XSLT_CM_SHOWADDINFO_REQUEST?infoID=23239_SiMobil&seqID=4",
      infoText: {
        subtitle: "Linee 442 e 443",
        content: "<p>Dalle <strong>ore 14:00</strong> del <strong>24 ottobre</strong> …</p><ul><li><strong>Ferrara, Scuola</strong></li></ul>",
      },
    },
  ];

  it("liest Titel, Untertitel, HTML und Link", () => {
    const [notice] = mapNotices(echt)!;
    expect(notice.title).toBe("Linee 442 e 443");
    expect(notice.subtitle).toBe("Linee 442 e 443");
    expect(notice.html).toContain("Ferrara, Scuola");
    expect(notice.url).toContain("SHOWADDINFO_REQUEST");
  });

  it("nimmt auch einen einzelnen Eintrag (kein Array)", () => {
    expect(mapNotices({ infoText: { content: "<p>Hinweis</p>" } })?.[0].html).toBe("<p>Hinweis</p>");
  });

  it("gibt ohne Meldungen nichts zurueck statt einer leeren Liste", () => {
    expect(mapNotices(null)).toBeUndefined();
    expect(mapNotices([])).toBeUndefined();
    expect(mapNotices([{ infoLinkText: "leer" }])).toBeUndefined();
  });

  /*
    Fahrt-Meldungen (Mals -> Bozen, 2026-12-13): `infoLinkText` ist leer, der
    Titel steht in `infoText.subject`. Wurde nur `infoLinkText` gelesen, hiess
    jede Meldung "Hinweis" (gemeldet 13.12.).
  */
  it("nimmt den Betreff als Titel, wenn infoLinkText leer ist", () => {
    const notices = mapNotices(tripInfos)!;
    expect(notices.map((n) => n.title)).toContain(
      "Bozen: Strecken wegen Fußballspiel geändert / Haltestellen nicht bedient",
    );
    expect(notices.every((n) => n.title !== "Hinweis")).toBe(true);
    expect(notices[0].html).toContain("Fußballspiele");
  });

  it("liest denselben Betreff auch aus der geschachtelten info-Form", () => {
    const [notice] = mapNotices({
      info: {
        infoLinkText: "",
        infoText: { content: "<p>Sperre</p>", subject: "Bozen: Umleitung" },
      },
    })!;
    expect(notice.title).toBe("Bozen: Umleitung");
  });
});
