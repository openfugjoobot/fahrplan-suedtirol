import { describe, expect, it } from "vitest";
import { de } from "@/i18n/messages/de";
import { en } from "@/i18n/messages/en";
import { it as itMessages } from "@/i18n/messages/it";
import type { MessageKey } from "@/i18n/messages";
import type { TFunction } from "@/i18n/provider";
import { mapUiLocale } from "../mapLocale";

/**
 * MapLibre beschriftet seine Knoepfe selbst — und zwar aus einer Tabelle, die
 * es nur im Konstruktor der Karte liest. Diese Tabelle muss unsere Sprache
 * sprechen, sonst steht in der deutschen Oberflaeche „Zoom in".
 */

function uebersetzer(katalog: Record<string, string>): TFunction {
  return (key, params) => {
    const text = katalog[key] ?? key;
    if (!params) return text;
    return Object.entries(params).reduce(
      (acc, [name, wert]) => acc.replaceAll(`{${name}}`, String(wert)),
      text,
    );
  };
}

describe("mapUiLocale", () => {
  it("uebersetzt Zoom, Norden und Standort aus dem Katalog", () => {
    const locale = mapUiLocale(uebersetzer(de));

    expect(locale["NavigationControl.ZoomIn"]).toBe(de["map.zoomIn"]);
    expect(locale["NavigationControl.ZoomOut"]).toBe(de["map.zoomOut"]);
    expect(locale["NavigationControl.ResetBearing"]).toBe(de["map.north"]);
    expect(locale["GeolocateControl.FindMyLocation"]).toBe(de["map.locate"]);
  });

  it("folgt der Sprache der Oberflaeche", () => {
    const deutsch = mapUiLocale(uebersetzer(de));
    const englisch = mapUiLocale(uebersetzer(en));
    const italienisch = mapUiLocale(uebersetzer(itMessages));

    expect(deutsch["NavigationControl.ResetBearing"]).toBe("Nach Norden ausrichten");
    expect(englisch["NavigationControl.ResetBearing"]).toBe("Face north");
    expect(italienisch["NavigationControl.ResetBearing"]).toBe("Orienta a nord");
  });

  it("laesst keinen Schluessel offen, den die Karte nicht kennt", () => {
    /*
      Tippfehler im Namespace fallen sonst still auf Englisch zurueck — MapLibre
      kennt nur diese Praefixe.
    */
    const locale = mapUiLocale(uebersetzer(de));
    for (const schluessel of Object.keys(locale)) {
      expect(schluessel).toMatch(/^(NavigationControl|GeolocateControl|Map)\./);
    }
  });

  it("benutzt nur Schluessel, die es im Katalog gibt", () => {
    const benutzt: MessageKey[] = ["map.zoomIn", "map.zoomOut", "map.north", "map.locate"];
    for (const key of benutzt) {
      expect(de[key]).toBeTruthy();
      expect(en[key]).toBeTruthy();
      expect(itMessages[key]).toBeTruthy();
    }
  });
});
