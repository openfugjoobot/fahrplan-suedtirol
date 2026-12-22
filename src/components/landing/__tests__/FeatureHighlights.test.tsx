import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { FeatureHighlights } from "../FeatureHighlights";
import { withI18n } from "@/i18n/testing";

describe("FeatureHighlights", () => {
  test("nennt drei Stichworte mit ihrem Satz", () => {
    render(withI18n(<FeatureHighlights />, "de"));
    for (const titel of [
      "Echtzeit, die den Namen verdient",
      "Bus, Bahn, Seilbahn: ein Plan",
      "Störungen, bevor du losfährst",
    ]) {
      expect(screen.getByText(titel)).toBeInTheDocument();
    }
    expect(screen.getAllByRole("term")).toHaveLength(3);
    expect(screen.getAllByRole("definition")).toHaveLength(3);
  });

  test("sammelt den Rest in einer Zeile, nicht in einer zweiten Liste", () => {
    render(withI18n(<FeatureHighlights />, "de"));
    expect(screen.getByText("Und außerdem:")).toBeInTheDocument();
    expect(screen.getByText("Verbindung nach deinen Regeln")).toBeInTheDocument();
    // Kein <ul> mit Haekchen: die Seite hat keine Listenwand mehr.
    expect(screen.queryByRole("list")).toBeNull();
  });
});
