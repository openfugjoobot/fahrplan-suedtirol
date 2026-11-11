import { describe, expect, it } from "vitest";
import { cachedJson, noStoreJson, upstreamError } from "@/lib/http";
import { EfaTimeout } from "@/efa/errors";

describe("cachedJson", () => {
  it("lässt den CDN cachen, aber nicht den Browser", async () => {
    const response = cachedJson({ ok: true }, 30);
    // s-maxage gilt dem geteilten Cache (CDN); ohne max-age hält der Browser
    // die Fahrplandaten nicht selbst und zeigt keine veralteten Abfahrten.
    expect(response.headers.get("Cache-Control")).toBe("public, s-maxage=30, stale-while-revalidate=30");
    expect(await response.json()).toEqual({ ok: true });
    expect(response.status).toBe(200);
  });

  it("noStoreJson verbietet jedem Cache das Halten", async () => {
    const response = noStoreJson({ ok: true });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ ok: true });
    expect(response.status).toBe(200);
  });

  it("Fehler werden nicht gecacht", async () => {
    const response = upstreamError(new EfaTimeout(15_000));
    expect(response.status).toBe(504);
    expect(response.headers.get("Cache-Control")).toBeNull();
  });
});
