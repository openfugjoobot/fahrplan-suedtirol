import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { FeatureHighlights } from "../FeatureHighlights";
import { withI18n } from "@/i18n/testing";

describe("FeatureHighlights", () => {
  test("stellt drei Highlights vor und sammelt den Rest in einer Liste", () => {
    render(withI18n(<FeatureHighlights />, "de"));
    for (const titel of [
      "Echtzeit, die den Namen verdient",
      "Bus, Bahn, Seilbahn: ein Plan",
      "Störungen, bevor du losfährst",
    ]) {
      expect(screen.getByRole("heading", { name: titel })).toBeInTheDocument();
    }
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });

  test("nennt die Restliste beim Namen", () => {
    render(withI18n(<FeatureHighlights />, "de"));
    expect(screen.getByText("Und außerdem:")).toBeInTheDocument();
  });
});
