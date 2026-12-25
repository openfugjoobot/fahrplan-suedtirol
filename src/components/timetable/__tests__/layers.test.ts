import { describe, expect, it } from "vitest";
import { bottomSheetVisible, cardLayout, type SheetInput } from "../layers";

/**
 * Die beiden Bedingungen standen als lange Ausdruecke in `TimetableApp` und
 * spiegelten Render-Bedingungen, die woanders standen. Hier halten die Tests
 * die Reihenfolge der Ebenen fest.
 */

const sheet = (over: Partial<SheetInput> = {}): SheetInput => ({
  isMobile: true,
  settingsOpen: false,
  messagesOpen: false,
  companionOpen: false,
  fareIndex: null,
  fareShown: false,
  detailOpen: false,
  sheetPraesent: false,
  trayOpen: false,
  showResult: false,
  startupNearby: false,
  listFilled: false,
  ...over,
});

describe("bottomSheetVisible", () => {
  it("gibt es auf dem Desktop nicht", () => {
    // Dort stehen die Knoepfe immer unten rechts; das Blatt liegt in einer Spalte.
    expect(bottomSheetVisible(sheet({ isMobile: false, messagesOpen: true }))).toBe(false);
  });

  it("zeigt Meldungen und Begleiter ohne weitere Bedingung", () => {
    expect(bottomSheetVisible(sheet({ settingsOpen: true }))).toBe(true);
    expect(bottomSheetVisible(sheet({ messagesOpen: true }))).toBe(true);
    expect(bottomSheetVisible(sheet({ companionOpen: true }))).toBe(true);
  });

  it("zeigt Tarife nur mit einer Verbindung dazu", () => {
    // Ohne Verbindung blieb einmal die Liste stehen, statt der Preise.
    expect(bottomSheetVisible(sheet({ fareIndex: 2, fareShown: true }))).toBe(true);
    expect(bottomSheetVisible(sheet({ fareIndex: 2, fareShown: false }))).toBe(false);
  });

  it("zeigt das Detail, solange es offen ist oder noch ausblendet", () => {
    expect(bottomSheetVisible(sheet({ detailOpen: true }))).toBe(true);
    // Austrittsanimation: das Blatt ist noch im Baum, die Knoepfe muessen wegbleiben.
    expect(bottomSheetVisible(sheet({ sheetPraesent: true }))).toBe(true);
  });

  it("laesst alles unten weg, solange Uhrzeit oder Filter offen sind", () => {
    // Das offene Feld braucht die Hoehe.
    const offen = { trayOpen: true };
    expect(bottomSheetVisible(sheet({ ...offen, messagesOpen: true }))).toBe(true);
    expect(bottomSheetVisible(sheet({ ...offen, detailOpen: true }))).toBe(false);
    expect(bottomSheetVisible(sheet({ ...offen, showResult: true, listFilled: true }))).toBe(false);
  });

  it("zeigt die Liste nur, wenn sie Inhalt hat", () => {
    expect(bottomSheetVisible(sheet({ showResult: true, listFilled: true }))).toBe(true);
    // Ohne Verbindungen/Abfahrten und ohne laufende Suche gibt es nichts zu zeigen.
    expect(bottomSheetVisible(sheet({ showResult: true, listFilled: false }))).toBe(false);
    expect(bottomSheetVisible(sheet({ showResult: false, listFilled: true }))).toBe(false);
  });

  it("zeigt die Umgebung beim Start", () => {
    expect(bottomSheetVisible(sheet({ startupNearby: true, listFilled: true }))).toBe(true);
    expect(bottomSheetVisible(sheet({ startupNearby: true, listFilled: false }))).toBe(false);
  });
});

describe("cardLayout", () => {
  it("ist auf dem Desktop immer aufgeklappt", () => {
    const layout = cardLayout({
      searchMode: "mask",
      isMobile: false,
      searchCompact: true,
      showResult: true,
      ringCollapsed: true,
    });
    expect(layout).toEqual({ ringCompact: false, maskCompact: false, searchExpanded: true });
  });

  it("klappt die Maske nur ueber searchCompact zu", () => {
    const zu = cardLayout({
      searchMode: "mask",
      isMobile: true,
      searchCompact: true,
      showResult: false,
      ringCollapsed: false,
    });
    expect(zu.maskCompact).toBe(true);
    expect(zu.searchExpanded).toBe(false);
  });

  it("klappt den Ring auch bei angezeigter Suche zu", () => {
    const layout = cardLayout({
      searchMode: "ring",
      isMobile: true,
      searchCompact: true,
      showResult: true,
      ringCollapsed: false,
    });
    expect(layout.ringCompact).toBe(true);
    expect(layout.searchExpanded).toBe(false);
  });

  it("klappt den Ring nach einem Tipp auf die Karte zu, auch ohne Suche", () => {
    // der Tipp auf die Karte macht den Ring immer zur Zeile.
    const layout = cardLayout({
      searchMode: "ring",
      isMobile: true,
      searchCompact: false,
      showResult: false,
      ringCollapsed: true,
    });
    expect(layout.ringCompact).toBe(true);
  });

  it("misst die Aufgeklapptheit an der sichtbaren Karte, nicht an beiden", () => {
    // Ring aufgeklappt, Maske schmal (Rest der anderen Flaeche): wischbar.
    const layout = cardLayout({
      searchMode: "ring",
      isMobile: true,
      searchCompact: true,
      showResult: false,
      ringCollapsed: false,
    });
    expect(layout.maskCompact).toBe(true);
    expect(layout.searchExpanded).toBe(true);
  });
});
