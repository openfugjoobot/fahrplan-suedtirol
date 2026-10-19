import userEvent from "@testing-library/user-event";
import { render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SearchSheet } from "../SearchSheet";

const wrap = (ui: React.ReactNode) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>
);

const stop = (id: string, name: string) => ({ id, name, place: "Bozen" }) as never;

describe("SearchSheet", () => {
  test("Suche ist erst möglich, wenn Start und Ziel gesetzt sind", async () => {
    const onSubmit = vi.fn();
    render(wrap(<SearchSheet onChange={() => {}} onSubmit={onSubmit} />));

    const button = screen.getByRole("button", { name: /verbindungen suchen/i });
    expect(button).toBeDisabled();

    await userEvent.click(button);
    expect(onSubmit).not.toHaveBeenCalled();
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

  test("Start und Ziel tauschen die Felder", async () => {
    render(
      wrap(
        <SearchSheet
          initial={{ from: stop("1", "Bozen"), to: stop("2", "Meran") }}
          onChange={() => {}}
          onSubmit={() => {}}
        />,
      ),
    );

    const [start, target] = screen.getAllByRole("combobox");
    expect(start).toHaveValue("Bozen");

    await userEvent.click(screen.getByRole("button", { name: /start und ziel tauschen/i }));

    expect(screen.getAllByRole("combobox")[0]).toHaveValue("Meran");
    expect(screen.getAllByRole("combobox")[1]).toHaveValue("Bozen");
    void target;
  });
});
