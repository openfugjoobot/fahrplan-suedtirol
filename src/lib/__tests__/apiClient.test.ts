import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiGet, apiSend } from "../apiClient";

/** Antwort wie aus einer Route: Status, Kopfzeilen, JSON-Körper. */
function antwort(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => {
      if (body === undefined) throw new SyntaxError("kein JSON");
      return body;
    },
  } as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiGet", () => {
  it("baut die Adresse mit Suchparametern und laesst leere Werte stehen", async () => {
    const fetch = vi.fn(async () => antwort({ ok: true }));
    vi.stubGlobal("fetch", fetch);

    await apiGet("/api/x", { a: "1", leer: "", fehlt: undefined, nichts: null });

    const [url] = fetch.mock.calls[0] as unknown as [string];
    expect(url).toBe("/api/x?a=1&leer=");
  });

  it("nimmt fertige URLSearchParams unveraendert", async () => {
    const fetch = vi.fn(async () => antwort({}));
    vi.stubGlobal("fetch", fetch);

    await apiGet("/api/x", new URLSearchParams({ a: "1" }));

    expect(fetch).toHaveBeenCalledWith("/api/x?a=1", expect.objectContaining({ method: "GET" }));
  });

  it("nimmt die Meldung des Servers, nicht den Katalogtext", async () => {
    vi.stubGlobal("fetch", async () => antwort({ message: "EFA hat abgelehnt", code: "efa_rejected" }, 502));

    const fehler = await apiGet("/api/x").catch((error: unknown) => error);

    expect(fehler).toBeInstanceOf(ApiError);
    expect(fehler).toMatchObject({ message: "EFA hat abgelehnt", status: 502, code: "efa_rejected" });
  });

  it("faellt auf den Katalogtext in der Sprache des Aufrufers zurueck", async () => {
    // 502 vom Proxy: kein JSON, also kein `message` — der Katalog muss tragen.
    vi.stubGlobal("fetch", async () => antwort(undefined, 502));

    const deutsch = await apiGet("/api/x", undefined, { locale: "de", errorKey: "error.departures" }).catch(
      (error: unknown) => error,
    );
    const italienisch = await apiGet("/api/x", undefined, { locale: "it", errorKey: "error.departures" }).catch(
      (error: unknown) => error,
    );

    expect(deutsch).toBeInstanceOf(ApiError);
    expect((deutsch as Error).message).toBe("Abfahrten nicht abrufbar");
    expect((italienisch as Error).message).not.toBe((deutsch as Error).message);
  });

  it("meldet einen Netzfehler als nicht erreichbaren Server", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });

    const fehler = await apiGet("/api/x", undefined, { locale: "de" }).catch((error: unknown) => error);

    expect(fehler).toBeInstanceOf(ApiError);
    expect(fehler).toMatchObject({ status: 0, message: "Der Fahrplan-Server ist nicht erreichbar." });
  });

  it("reicht einen Abbruch unveraendert durch", async () => {
    const abbruch = new DOMException("abgebrochen", "AbortError");
    vi.stubGlobal("fetch", async () => {
      throw abbruch;
    });

    await expect(apiGet("/api/x")).rejects.toBe(abbruch);
  });
});

describe("apiSend", () => {
  it("schickt JSON mit der Methode des Aufrufers", async () => {
    const fetch = vi.fn(async () => antwort({ ok: true }));
    vi.stubGlobal("fetch", fetch);

    await apiSend("/api/x", "PATCH", { phase: "riding" });

    expect(fetch).toHaveBeenCalledWith(
      "/api/x",
      expect.objectContaining({
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phase: "riding" }),
      }),
    );
  });

  it("wirft auch bei einem Fehlerstatus", async () => {
    vi.stubGlobal("fetch", async () => antwort({ message: "ungueltig" }, 400));

    await expect(apiSend("/api/x", "POST", {})).rejects.toBeInstanceOf(ApiError);
  });
});
