import { afterEach, describe, expect, it, vi } from "vitest";
import { render as rtlRender, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { withI18n } from "@/i18n/testing";
import { ShareActionButton } from "../ShareActionButton";

const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));

const payload = () => ({ text: "Verbindung 17:25", url: "https://example.test/de/fahrplan?x=1" });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ShareActionButton", () => {
  it("prefers the system share sheet and does not touch the clipboard", async () => {
    const share = vi.fn(async () => {});
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { share, clipboard: { writeText } });

    render(<ShareActionButton payload={payload} label="Teilen" />);
    await userEvent.click(screen.getByRole("button", { name: "Teilen" }));

    expect(share).toHaveBeenCalledWith({ text: "Verbindung 17:25", url: "https://example.test/de/fahrplan?x=1" });
    expect(writeText).not.toHaveBeenCalled();
  });

  it("falls back to the clipboard and confirms it, also for screen readers", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });

    render(<ShareActionButton payload={payload} label="Teilen" />);
    await userEvent.click(screen.getByRole("button", { name: "Teilen" }));

    expect(writeText).toHaveBeenCalledWith("Verbindung 17:25\nhttps://example.test/de/fahrplan?x=1");
    // Der Knopf benennt den neuen Zustand, und die Statuszeile sagt ihn an.
    expect(screen.getByRole("button", { name: /Link kopiert/i })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/Link kopiert/i);
  });

  it("treats a cancelled share dialog as normal, not as a failure", async () => {
    const share = vi.fn(async () => {
      throw new DOMException("abgebrochen", "AbortError");
    });
    vi.stubGlobal("navigator", { share, clipboard: { writeText: vi.fn() } });

    render(<ShareActionButton payload={payload} label="Teilen" />);
    await userEvent.click(screen.getByRole("button", { name: "Teilen" }));

    expect(screen.getByRole("button", { name: "Teilen" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("says so when sharing is impossible", async () => {
    vi.stubGlobal("navigator", {
      clipboard: {
        writeText: async () => {
          throw new Error("kein Zugriff");
        },
      },
    });

    render(<ShareActionButton payload={payload} label="Teilen" />);
    await userEvent.click(screen.getByRole("button", { name: "Teilen" }));

    expect(screen.getByRole("button", { name: /nicht möglich|fehlgeschlagen/i })).toBeInTheDocument();
  });

  it("builds the payload only when pressed", () => {
    const payload = vi.fn(() => ({ text: "t", url: "u" }));
    render(<ShareActionButton payload={payload} label="Teilen" />);
    expect(payload).not.toHaveBeenCalled();
  });
});
