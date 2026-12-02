import userEvent from "@testing-library/user-event";
import { render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SearchSheet } from "../SearchSheet";
import { withI18n } from "@/i18n/testing";

const wrap = (ui: React.ReactNode) =>
  withI18n(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {ui}
    </QueryClientProvider>,
  );

const stop = (id: string, name: string) => ({ id, name, place: "Bozen" }) as never;

describe("SearchSheet", () => {
  test("ohne Suchbutton: ohne Start wird nichts ausgelöst", async () => {
    vi.useFakeTimers();
    const onSubmit = vi.fn();
    render(wrap(<SearchSheet onChange={() => {}} onSubmit={onSubmit} />));

    // Es gibt keinen Submit-Button mehr — gesucht wird automatisch.
    expect(screen.queryByRole("button", { name: /verbindungen suchen/i })).not.toBeInTheDocument();

    vi.advanceTimersByTime(1000);
    expect(onSubmit).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  test("Verkehrsmittel-Chip ist per Tastatur umschaltbar", async () => {
    const onChange = vi.fn();
    render(wrap(<SearchSheet onChange={onChange} onSubmit={() => {}} />));

    const chip = screen.getByRole("button", { name: "Bus" });
    expect(chip).toHaveAttribute("aria-pressed", "true");

    chip.focus();
    await userEvent.keyboard("{Enter}");

    expect(chip).toHaveAttribute("aria-pressed", "false");
    expect(onChange).toHaveBeenCalled();
  });

  test("zugeklappt: der Griff ruft onExpandRequest", async () => {
    const onExpandRequest = vi.fn();
    render(
      wrap(<SearchSheet mobile compact onChange={() => {}} onSubmit={() => {}} onExpandRequest={onExpandRequest} />),
    );

    const pfeil = screen.getByRole("button", { name: "Suchmaske öffnen" });
    expect(pfeil).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(pfeil);

    expect(onExpandRequest).toHaveBeenCalledTimes(1);
  });

  test("aufgeklappt: der Griff ruft onCollapseRequest", async () => {
    const onCollapseRequest = vi.fn();
    render(
      wrap(<SearchSheet mobile onChange={() => {}} onSubmit={() => {}} onCollapseRequest={onCollapseRequest} />),
    );

    const pfeil = screen.getByRole("button", { name: "Suchmaske schließen" });
    expect(pfeil).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(pfeil);

    expect(onCollapseRequest).toHaveBeenCalledTimes(1);
  });

  test("ohne mobile: kein Griff", () => {
    render(wrap(<SearchSheet onChange={() => {}} onSubmit={() => {}} />));
    expect(screen.queryByRole("button", { name: "Suchmaske öffnen" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Suchmaske schließen" })).not.toBeInTheDocument();
  });

  test("Start und Ziel tauschen meldet getauschte Werte", async () => {
    const onChange = vi.fn();
    render(
      wrap(
        <SearchSheet
          initial={{ from: stop("1", "Bozen"), to: stop("2", "Meran") }}
          onChange={onChange}
          onSubmit={() => {}}
        />,
      ),
    );

    expect(screen.getAllByRole("combobox")[0]).toHaveValue("Bozen");

    await userEvent.click(screen.getByRole("button", { name: /start und ziel tauschen/i }));

    // Kontrolliert: die Maske gibt die getauschten Werte nach außen, der
    // Parent entscheidet über die Anzeige.
    const last = onChange.mock.calls.at(-1)?.[0];
    expect(last.from.name).toBe("Meran");
    expect(last.to.name).toBe("Bozen");
  });

  test("fehlgeschlagene Ortung wird als Statusmeldung angezeigt", () => {
    render(
      wrap(<SearchSheet onChange={() => {}} onSubmit={() => {}} locationError />),
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Standort konnte nicht aktualisiert werden.",
    );
  });
});
