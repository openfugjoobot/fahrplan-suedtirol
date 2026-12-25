import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { withI18n } from "@/i18n/testing";
import { FilterControls } from "../FilterControls";
import { DEFAULT_FILTERS, activeFilterCount } from "../filters";
import type { SearchOptions } from "@/domain/searchOptions";

/** Deutsche Beschriftungen: die App ist mehrsprachig, die Tests pruefen Deutsch. */
const zeige = (value: SearchOptions = DEFAULT_FILTERS) => {
  const onChange = vi.fn();
  render(withI18n(<FilterControls value={value} onChange={onChange} />));
  return onChange;
};

describe("FilterControls", () => {
  it("meldet die gewaehlte Verbindungsart", async () => {
    const onChange = zeige();
    await userEvent.click(screen.getByRole("button", { name: "kurze Wege" }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ routeType: "leastwalking" }));
  });

  it("bietet Direktverbindung (0 Umstiege) als letzte Option an", async () => {
    const onChange = zeige();
    const umstiege = screen.getByRole("group", { name: "Umstiege" });
    const knoepfe = [...umstiege.querySelectorAll("button")];
    // Reihenfolge: beliebig, max. 1, max. 2, direkt.
    expect(knoepfe.map((b) => b.textContent)).toEqual(["beliebig", "max. 1", "max. 2", "direkt"]);
    const direkt = screen.getByRole("button", { name: "direkt" });
    expect(direkt).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(direkt);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ maxChanges: 0 }));
  });

  it("setzt auf die Standardwerte zurueck", async () => {
    const onChange = zeige({ ...DEFAULT_FILTERS, routeType: "leastwalks" as never });
    const knopf = screen.getByRole("button", { name: /zurücksetzen/i });
    // Oben rechts in der Kopfzeile der ersten Gruppe, nicht in einer eigenen
    // Zeile darunter — sonst lag er auf dem Telefon unter der Falz.
    const kopf = screen.getByText("Verbindungsart").parentElement;
    expect(kopf).toContainElement(knopf);
    expect(kopf?.className).toContain("mb-1");
    await userEvent.click(knopf);
    expect(onChange).toHaveBeenCalledWith(DEFAULT_FILTERS);
  });

  it("zaehlt aktive Filter", () => {
    expect(activeFilterCount(DEFAULT_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...DEFAULT_FILTERS, routeType: "leastwalking" })).toBe(1);
    // Direktverbindung zaehlt mit.
    expect(activeFilterCount({ ...DEFAULT_FILTERS, maxChanges: 0 })).toBe(1);
  });

  /*
    Die entfernten Filter werden gegen EFA geprueft begruendet: Verkehrsmittel
    steht in der Hauptmaske, `changeSpeed` zeigte keinen Unterschied,
    `bikeTakeAlong` ist kein gueltiger Optionsname (EFA kennt nur `bike`).
    Die Barrierefreiheit-Haekchen sind am 17.12. auf Wunsch ganz entfallen.
  */
  it("bietet die entfernten Filter nicht mehr an", () => {
    zeige();
    expect(screen.queryByText("Verkehrsmittel")).toBeNull();
    expect(screen.queryByText("Fußweg-Geschwindigkeit")).toBeNull();
    expect(screen.queryByText(/Fahrradmitnahme/)).toBeNull();
    expect(screen.queryByText("Barrierefreiheit")).toBeNull();
    expect(screen.queryByText(/Fernverkehr/)).toBeNull();
    expect(screen.queryByText(/Treppen/)).toBeNull();
    expect(screen.getByText("Verbindungsart")).toBeInTheDocument();
    expect(screen.getByText("Umstiege")).toBeInTheDocument();
  });
});
