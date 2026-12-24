import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { FeatureHighlights } from "../FeatureHighlights";
import { withI18n } from "@/i18n/testing";

describe("FeatureHighlights", () => {
  test("nennt drei Stichworte mit ihrem Satz", () => {
    render(withI18n(<FeatureHighlights />, "de"));
    for (const titel of [
      "Verspätung, Ausfall, Steigwechsel",
      "Bus, Bahn, Seilbahn",
      "Störungen vor der Abfahrt",
    ]) {
      expect(screen.getByText(titel)).toBeInTheDocument();
    }
    expect(screen.getAllByRole("term")).toHaveLength(3);
    expect(screen.getAllByRole("definition")).toHaveLength(3);
  });

});
