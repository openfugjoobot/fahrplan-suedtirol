import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import NotFound from "../[locale]/not-found";
import { withI18n } from "@/i18n/testing";

describe("404-Seite", () => {
  test("sagt in der Sprache des Abschnitts Bescheid und führt zur Suche", () => {
    render(withI18n(<NotFound />, "it"));
    expect(screen.getByText("Questa pagina non esiste")).toBeInTheDocument();
    // Der Weg zurück bleibt in derselben Sprache.
    expect(screen.getByRole("link", { name: "Alla ricerca" })).toHaveAttribute("href", "/it/fahrplan");
  });

  test("trägt das Schild aus den Meldungen", () => {
    const { container } = render(withI18n(<NotFound />, "de"));
    // Dasselbe Symbol wie bei Linien-Infos in der Meldungsliste.
    expect(container.querySelector(".fp-notfound__mark svg")).not.toBeNull();
  });

  test("deutsche Fassung", () => {
    render(withI18n(<NotFound />, "de"));
    expect(screen.getByText("Diese Seite gibt es nicht")).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/de/fahrplan");
  });
});
