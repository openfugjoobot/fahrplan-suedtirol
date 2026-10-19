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
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new DOMException("timed out", "TimeoutError");
    }));
    const res = await efaGet("XML_TRIP_REQUEST2", {});
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.name).toBe("EfaTimeout");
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
