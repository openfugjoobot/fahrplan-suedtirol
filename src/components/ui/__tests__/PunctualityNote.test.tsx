import { describe, it, expect } from "vitest";
import { render as rtlRender, screen } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";
import { DeltaText } from "../PunctualityNote";

/** Deutsche Beschriftungen: der Katalog ist die Wahrheit fuer die Tests. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));

describe("DeltaText", () => {
  it("sagt die Einzahl bei genau einer Minute", () => {
    render(<DeltaText minutes={1} />);
    expect(screen.getByText("1 Minute Verspätung")).toBeInTheDocument();
  });

  it("sagt die Mehrzahl ab zwei Minuten", () => {
    render(<DeltaText minutes={2} />);
    expect(screen.getByText("Verspätung 2 Minuten")).toBeInTheDocument();
  });

  it("sagt Verfrühungen ebenfalls in der Einzahl", () => {
    render(<DeltaText minutes={-1} />);
    expect(screen.getByText("1 Minute zu früh")).toBeInTheDocument();
  });
});
