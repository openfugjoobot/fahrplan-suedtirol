import { renderHook, act, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useSearchView } from "../useSearchView";
import { withI18n } from "@/i18n/testing";
import type { SearchFormValue } from "@/components/search/SearchSheet";

const wrap = ({ children }: { children: React.ReactNode }) =>
  withI18n(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {children}
    </QueryClientProvider>,
  );

const stop = (id: string, name: string) => ({ id, name, place: "Bozen" }) as never;

const value = (from: ReturnType<typeof stop> | null, to: ReturnType<typeof stop> | null): SearchFormValue => ({
  from,
  to,
  via: null,
  date: "",
  time: "",
  arrival: false,
  options: {},
});

describe("useSearchView.backToMyLocation", () => {
  /*
    Das X im Startfeld leert NUR den Start. Vorher setzte es auch `to`/`via`
    auf null — wer Start und Ziel gewaehlt hatte und den Start korrigierte,
    verlor das Ziel (gemeldet 28.11.).
  */
  test("leert den Start, das Ziel bleibt stehen", () => {
    const { result } = renderHook(() => useSearchView(), { wrapper: wrap });

    act(() => {
      result.current.changeForm(value(stop("1", "Bozen"), stop("2", "Meran")));
    });
    expect(result.current.form?.to?.name).toBe("Meran");

    act(() => {
      result.current.backToMyLocation();
    });

    expect(result.current.form?.from).toBeNull();
    expect(result.current.form?.to?.name).toBe("Meran");
  });

  test("nur Start gesetzt: es bleibt beim leeren Start", () => {
    const { result } = renderHook(() => useSearchView(), { wrapper: wrap });

    act(() => {
      result.current.changeForm(value(stop("1", "Bozen"), null));
    });
    act(() => {
      result.current.backToMyLocation();
    });

    expect(result.current.form?.from).toBeNull();
    expect(result.current.form?.to).toBeNull();
  });
});

describe("useSearchView.locate", () => {
  /*
    Der Ortungs-Knopf hat frueher ein vorhandenes `myLocation` wiederverwendet.
    Seit dem einen Fix beim Start war das immer gesetzt — der Knopf lieferte
    also die Position vom Seitenaufruf statt einer neuen (gemeldet 02.12.).
  */
  const getCurrentPosition = vi.fn();
  /**
   * Uhr fuer den Frische-Cache steuern (`LOCATION_FRESH_MS`, 10 s). `Date.now`
   * wird ersetzt, `new Date()` im Rest des Hooks bleibt echt — sonst haengen
   * die Timer von `waitFor`/`settlePeek`.
   */
  let clock = 1_000_000;
  const fix = (longitude: number, latitude: number) =>
    ({ coords: { longitude, latitude } }) as GeolocationPosition;
  /** Browser antwortet erfolgreich. */
  const answer = (longitude: number, latitude: number) => {
    getCurrentPosition.mockImplementationOnce((ok: PositionCallback) =>
      ok(fix(longitude, latitude)),
    );
  };
  /** Browser antwortet mit Fehler (Timeout, Berechtigung entzogen). */
  const fail = () => {
    getCurrentPosition.mockImplementationOnce(
      (_ok: PositionCallback, err?: PositionErrorCallback | null) =>
        err?.({} as GeolocationPositionError),
    );
  };

  beforeEach(() => {
    clock = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => clock);
    getCurrentPosition.mockReset();
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, "geolocation");
  });

  test("holt nach Ablauf der Frische eine neue Position", async () => {
    answer(11.1, 46.1); // Start-Fix beim Oeffnen
    const { result } = renderHook(() => useSearchView(), { wrapper: wrap });
    await waitFor(() => expect(result.current.myLocation).toBe("11.100000,46.100000"));

    clock += 60_000; // Fix ist aelter als LOCATION_FRESH_MS
    answer(11.2, 46.2); // frischer Fix beim Knopf
    await act(async () => {
      await result.current.locate("start");
    });

    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(result.current.form?.from?.coords).toBe("11.200000,46.200000");
    expect(result.current.myLocation).toBe("11.200000,46.200000");
    expect(result.current.locationError).toBe(false);
  });

  test("verwendet einen wenige Sekunden alten Fix ohne neues GPS", async () => {
    answer(11.1, 46.1);
    const { result } = renderHook(() => useSearchView(), { wrapper: wrap });
    await waitFor(() => expect(result.current.myLocation).toBe("11.100000,46.100000"));

    clock += 5_000; // innerhalb von LOCATION_FRESH_MS
    await act(async () => {
      await result.current.locate("start");
    });

    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(result.current.form?.from?.coords).toBe("11.100000,46.100000");
    expect(result.current.locationError).toBe(false);
  });

  test("faellt bei einem Fehlschlag auf den letzten Fix zurueck und meldet es", async () => {
    answer(11.1, 46.1);
    const { result } = renderHook(() => useSearchView(), { wrapper: wrap });
    await waitFor(() => expect(result.current.myLocation).toBe("11.100000,46.100000"));

    clock += 60_000;
    fail();
    await act(async () => {
      await result.current.locate("start");
    });

    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
    // Kein neuer Fix: der bekannte Standort bleibt als Start stehen.
    expect(result.current.form?.from?.coords).toBe("11.100000,46.100000");
    // Und die Maske sagt, dass die Aktualisierung nicht ging.
    expect(result.current.locationError).toBe(true);
  });
});

describe("useSearchView.refreshLocation", () => {
  const getCurrentPosition = vi.fn();

  beforeEach(() => {
    window.history.replaceState({}, "", "/?stop=skip-start-fix");
    getCurrentPosition.mockReset();
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition },
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, "geolocation");
    window.history.replaceState({}, "", "/");
  });

  test("liefert den frisch georteten Punkt fuer die Kartenmitte", async () => {
    getCurrentPosition.mockImplementationOnce((ok: PositionCallback) =>
      ok({
        coords: { longitude: 11.3, latitude: 46.5, accuracy: 8 },
      } as GeolocationPosition),
    );
    const { result } = renderHook(() => useSearchView(), { wrapper: wrap });

    let target: { lat: number; lon: number } | null = null;
    await act(async () => {
      target = await result.current.refreshLocation();
    });

    expect(target).toEqual({ lat: 46.5, lon: 11.3 });
    expect(result.current.myLocation).toBe("11.300000,46.500000");
    expect(result.current.locationError).toBe(false);
  });
});

describe("useSearchView.runSearch vom eigenen Standort", () => {
  /*
    Suche vom eigenen Standort holt vor der Abfrage eine frische GPS-Position.
    Vorher blieb das alte Koordinatenpaar aus dem Formular stehen, auch wenn
    man sich inzwischen bewegt hatte (gemeldet 19.12.).
  */
  const getCurrentPosition = vi.fn();
  const fix = (longitude: number, latitude: number) =>
    ({
      coords: { longitude, latitude, accuracy: 5 },
    }) as GeolocationPosition;

  beforeEach(() => {
    window.history.replaceState({}, "", "/?stop=skip-start-fix");
    getCurrentPosition.mockReset();
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL) =>
        new Response(
          JSON.stringify(
            String(url).includes("/api/connections")
              ? { connections: [] }
              : { departures: [], meta: { stopName: "", updatedAt: 0 } },
          ),
          { status: 200 },
        ),
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "geolocation");
    window.history.replaceState({}, "", "/");
  });

  test("verwendet eine frisch ermittelte Position fuer die Verbindungssuche", async () => {
    getCurrentPosition.mockImplementationOnce((ok: PositionCallback) =>
      ok(fix(11.2, 46.2)),
    );
    const { result } = renderHook(() => useSearchView(), { wrapper: wrap });

    act(() => {
      result.current.changeForm({
        from: {
          id: "11.1,46.1",
          name: "Dein Standort",
          coords: "11.1,46.1",
          kind: "location",
        },
        to: { id: "66000210", name: "Meran, Bahnhof", kind: "stop" },
        via: null,
        date: "",
        time: "",
        arrival: false,
        options: {},
      });
    });

    await act(async () => {
      await result.current.runSearch(result.current.form!);
    });

    expect(getCurrentPosition).toHaveBeenCalledWith(
      expect.any(Function),
      expect.any(Function),
      expect.objectContaining({ maximumAge: 0, enableHighAccuracy: true }),
    );
    expect(result.current.form?.from?.id).toBe("11.200000,46.200000");
    expect(result.current.form?.from?.coords).toBe("11.200000,46.200000");
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("from=11.200000%2C46.200000"),
      expect.objectContaining({ method: "GET" }),
    );
  });
});
