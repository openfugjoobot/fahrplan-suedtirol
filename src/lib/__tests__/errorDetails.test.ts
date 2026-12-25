import { describe, expect, test } from "vitest";
import { ApiError } from "@/lib/apiClient";
import { errorDetails } from "../errorDetails";

describe("errorDetails", () => {
  test("nennt Code und Status einer API-Antwort", () => {
    expect(errorDetails(new ApiError("Der Fahrplan-Server ist nicht erreichbar.", 502, "efa_unavailable"))).toBe(
      "efa_unavailable · HTTP 502",
    );
  });

  test("ohne Code bleibt der Status", () => {
    expect(errorDetails(new ApiError("kaputt", 500))).toBe("HTTP 500");
  });

  test("ohne Netz (Status 0, kein Code) bleibt die Meldung", () => {
    expect(errorDetails(new ApiError("Der Fahrplan-Server ist nicht erreichbar.", 0))).toBe(
      "Der Fahrplan-Server ist nicht erreichbar.",
    );
  });

  test("fremder Fehler: dessen Meldung", () => {
    expect(errorDetails(new Error("boom"))).toBe("boom");
    expect(errorDetails("kein Fehlerobjekt")).toBeUndefined();
  });
});
