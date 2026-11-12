import { describe, expect, it } from "vitest";

import { DEMO_ROUTE, ersterTreffer, toDemoRoute } from "../demoRoute";

/**
 * Die Beispielverbindung auf der Landing-Karte.
 *
 * Sie wird bei jedem Seitenaufruf neu berechnet (`/api/connections`) und nur
 * gezeichnet — die Karte bleibt ohne Aktionen. Getestet wird hier die
 * Umformung: EFA-Pfad („lon,lat lon,lat …") → GeoJSON-Linie, und was
 * passiert, wenn die Antwort leer oder kaputt ist.
 */

const pfad = "11.3583,46.4966 11.3520,46.4975 11.3440,46.4972 11.3401,46.4971";

describe("toDemoRoute", () => {
  it("macht aus der ersten Verbindung eine Linie mit den richtigen Endpunkten", () => {
    const antwort = {
      connections: [
        {
          legs: [
            { mot: "bus", modeType: "3", path: pfad },
          ],
        },
      ],
    };
    const route = toDemoRoute(antwort);
    expect(route).not.toBeNull();
    const [linie] = route!.features;
    expect(linie.geometry.type).toBe("LineString");
    // EFA liefert lon,lat — GeoJSON will lon,lat. Punktzahl muss vollstaendig sein.
    expect(linie.geometry.coordinates).toHaveLength(4);
    expect(linie.geometry.coordinates[0]).toEqual([11.3583, 46.4966]);
    expect(linie.geometry.coordinates[3]).toEqual([11.3401, 46.4971]);
    expect(linie.properties.kind).toBe("bus");
  });

  it("setzt mehrere Etappen aneinander, ohne Luecken zu erfinden", () => {
    const antwort = {
      connections: [
        {
          legs: [
            { mot: "bus", path: "11.3583,46.4966 11.3520,46.4975" },
            { mot: "train", path: "11.3520,46.4975 11.3401,46.4971" },
          ],
        },
      ],
    };
    const route = toDemoRoute(antwort);
    expect(route!.features).toHaveLength(1);
    // Ein LineString, nicht zwei: sonst zeichnet MapLibre zwei Linien.
    expect(route!.features[0].geometry.coordinates).toHaveLength(3);
  });

  it("liefert null, wenn keine Verbindung da ist", () => {
    expect(toDemoRoute({ connections: [] })).toBeNull();
    expect(toDemoRoute({})).toBeNull();
    expect(toDemoRoute(null)).toBeNull();
    expect(toDemoRoute({ connections: [{ legs: [] }] })).toBeNull();
    expect(toDemoRoute({ connections: [{ legs: [{ path: "" }] }] })).toBeNull();
  });

  it("verwirft Punkte, die keine Zahlen sind", () => {
    const antwort = {
      connections: [{ legs: [{ mot: "bus", path: "11.3583,46.4966 kaputt, 11.3401,46.4971" }] }],
    };
    const route = toDemoRoute(antwort);
    expect(route!.features[0].geometry.coordinates).toEqual([
      [11.3583, 46.4966],
      [11.3401, 46.4971],
    ]);
  });
});

describe("ersterTreffer", () => {
  it("nimmt die Haltestelle, die der Name am besten trifft", () => {
    /* EFA sortiert nach Relevanz, aber nicht immer ist Platz 1 der Bahnhof:
       „Bahnhof Bozen" liefert zuerst „Bahnhof Bozen" (richtig), „Bolzano
       Gericht" liefert „Gericht" erst nach Straßen. */
    expect(
      ersterTreffer(
        [
          { id: "66002090", name: "Via Defregger" },
          { id: "66002099", name: "Gericht" },
        ],
        "Bolzano Gericht",
      ),
    ).toBe("66002099");
  });

  it("nimmt sonst den ersten Treffer", () => {
    expect(ersterTreffer([{ id: "66001234", name: "Irgendwas" }])).toBe("66001234");
    expect(ersterTreffer([])).toBeNull();
  });
});

describe("DEMO_ROUTE", () => {
  /*
    Die Beispielstrecke ist Inhalt, nicht Technik: aendert jemand das Ziel,
    soll das hier sichtbar auffallen und nicht still auf der Seite landen.
  */
  it("faehrt von Bozen Bahnhof zur Feuerwehr Bozen", () => {
    expect(DEMO_ROUTE.von).toBe("Bahnhof Bozen");
    expect(DEMO_ROUTE.nach).toBe("Feuerwehr");
    /*
      Gepinnt: „Feuerwehr" allein gibt es landesweit Dutzende Male. Ohne ID
      nahm die Suche je nach Datenstand Ahornach oder Eppan statt Bozen.
    */
    expect(DEMO_ROUTE.nachId).toBe("66002202");
    expect(DEMO_ROUTE.vonId).toBe("66000468");
  });
});
