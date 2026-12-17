import { describe, expect, test, vi } from "vitest";
import { render as rtlRender } from "@testing-library/react";
import { withI18n } from "@/i18n/testing";

/** Deutsche Beschriftungen: die App ist mehrsprachig, die Tests prüfen Deutsch. */
const render = (ui: React.ReactNode) => rtlRender(withI18n(ui));
import { DragSheet } from "@/components/ui/DragSheet";

describe("DragSheet", () => {
  test("Stufe kommt von außen und wird gemeldet", () => {
    const onSnapChange = vi.fn();
    render(
      <DragSheet snap="peek" onSnapChange={onSnapChange}>
        <p>Inhalt</p>
      </DragSheet>,
    );
    expect(onSnapChange).toHaveBeenCalledWith("peek");
  });
});
