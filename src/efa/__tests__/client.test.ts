import { describe, it, expect, vi, afterEach } from "vitest";
import { efaGet } from "../client";

afterEach(() => vi.unstubAllGlobals());

describe("efaGet", () => {
  it("returns data on 200", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ trips: [] }), { status: 200 })));
    const res = await efaGet<{ trips: unknown[] }>("XML_TRIP_REQUEST2", { sessionID: 0 });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.trips).toEqual([]);
  });

  it("normalises a transport failure into EfaUnavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("fetch failed");
    }));
    const res = await efaGet("XML_TRIP_REQUEST2", {});
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.name).toBe("EfaUnavailable");
  });

  it("maps a timeout to EfaTimeout", async () => {
    const fetchMock = vi.fn(async () => {
      throw new DOMException("timed out", "TimeoutError");
    });
    vi.stubGlobal("fetch", fetchMock);
    const res = await efaGet("XML_TRIP_REQUEST2", {});
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.name).toBe("EfaTimeout");
  });

  it("wiederholt einen Timeout nicht", async () => {
    const fetchMock = vi.fn(async () => {
      throw new DOMException("timed out", "TimeoutError");
    });
    vi.stubGlobal("fetch", fetchMock);

    await efaGet("XML_TRIP_REQUEST2", {});

    /*
      Ein zweiter Versuch nach einem Timeout verdoppelt nur die Wartezeit
      (15 s -> 30 s im Ausfall). Nur Transportfehler werden wiederholt.
    */
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("wiederholt einen Transportfehler genau einmal", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    vi.stubGlobal("fetch", fetchMock);

    await efaGet("XML_TRIP_REQUEST2", {});

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("surfaces itdMessageList warnings hidden inside a 200", async () => {
    const body = { itdMessageList: [{ code: "-10015", message: "EFA-Warnung" }] };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })));
    const res = await efaGet("XML_TRIP_REQUEST2", {});
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.warnings).toHaveLength(1);
  });

  it("rejects non-JSON bodies", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>nope</html>", { status: 200 })));
    const res = await efaGet("XML_TRIP_REQUEST2", {});
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.name).toBe("EfaUnavailable");
  });

  it("maps an HTTP error to EfaRejected", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    const res = await efaGet("XML_TRIP_REQUEST2", {});
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.name).toBe("EfaRejected");
  });
});
