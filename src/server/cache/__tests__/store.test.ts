import { describe, it, expect, vi } from "vitest";
import { TtlCache } from "../store";

function cache(now: () => number) {
  return new TtlCache({ path: ":memory:", now });
}

describe("TtlCache", () => {
  it("serves a stored value without recomputing", async () => {
    const clock = { now: 1_000 };
    const sut = cache(() => clock.now);
    const compute = vi.fn(async () => "value");
    await sut.wrap("k", 10, compute);
    await sut.wrap("k", 10, compute);
    expect(compute).toHaveBeenCalledTimes(1);
    sut.close();
  });

  it("recomputes after expiry", async () => {
    const clock = { now: 1_000 };
    const sut = cache(() => clock.now);
    const compute = vi.fn(async () => "value");
    await sut.wrap("k", 10, compute);
    clock.now += 11_000;
    await sut.wrap("k", 10, compute);
    expect(compute).toHaveBeenCalledTimes(2);
    sut.close();
  });

  it("shares one in-flight computation for concurrent callers", async () => {
    const sut = cache(() => 1_000);
    let resolve!: (v: string) => void;
    const compute = vi.fn(() => new Promise<string>((r) => { resolve = r; }));
    const a = sut.wrap("k", 10, compute);
    const b = sut.wrap("k", 10, compute);
    resolve("value");
    expect(await a).toBe("value");
    expect(await b).toBe("value");
    expect(compute).toHaveBeenCalledTimes(1);
    sut.close();
  });

  it("does not cache failures", async () => {
    const sut = cache(() => 1_000);
    await expect(sut.wrap("k", 10, async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(await sut.wrap("k", 10, async () => "recovered")).toBe("recovered");
    sut.close();
  });
});
