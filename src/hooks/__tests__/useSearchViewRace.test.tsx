import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, test, vi } from "vitest";
import { withI18n } from "@/i18n/testing";

/*
  Zwei schnelle Suchen bzw. zwei schnelle Klicks auf „Später": die langsamere
  erste Antwort darf die zweite nicht ueberschreiben.

  `runSearch` ist asynchron — deshalb wird hier durchgaengig `await act(async …)`
  benutzt. Mit synchronem `act` bleibt die Zusage offen, die Testkomponente
  wird mitten im naechsten Test abgeraeumt, und `result.current` ist dann null.
*/

type Antwort = { onSuccess?: (result: { connections: unknown[]; origin?: string; destination?: string }) => void };
const pending: Antwort[] = [];

vi.mock("@/hooks/useConnections", () => ({
  useConnectionSearch: () => ({
    mutate: (_vars: unknown, options?: Antwort) => {
      pending.push(options ?? {});
    },
    data: undefined,
    variables: undefined,
    isPending: false,
    isIdle: true,
    error: null,
    reset: () => {},
  }),
}));

import { useSearchView } from "../useSearchView";
import type { SearchFormValue } from "@/components/search/SearchSheet";

const wrap = ({ children }: { children: React.ReactNode }) =>
  withI18n(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {children}
    </QueryClientProvider>,
  );

const stop = (id: string, name: string) => ({ id, name, place: "Bozen" }) as never;
const verbindung = (line: string) => ({ legs: [{ line }] }) as never;

const value: SearchFormValue = {
  from: stop("1", "Bozen"),
  to: stop("2", "Meran"),
  via: null,
  date: "",
  time: "",
  arrival: false,
  options: {},
};

describe("useSearchView: Reihenfolge der Antworten", () => {
  test("verwirft die verspaetete Antwort einer ueberholten Seite", async () => {
    pending.length = 0;
    const { result } = renderHook(() => useSearchView(), { wrapper: wrap });

    await act(async () => result.current.changeForm(value));
    await act(async () => result.current.goPage("next"));
    await act(async () => result.current.goPage("next"));

    expect(pending).toHaveLength(2);

    // Die ERSTE Anfrage antwortet zuletzt — sie darf nichts mehr schreiben.
    await act(async () => pending[0]?.onSuccess?.({ connections: [verbindung("alt")] }));
    expect(result.current.connections).toHaveLength(0);

    await act(async () => pending[1]?.onSuccess?.({ connections: [verbindung("neu")] }));
    expect(result.current.connections).toHaveLength(1);
  });

  test("eine neue Suche ueberholt eine laufende Seite", async () => {
    pending.length = 0;
    const { result } = renderHook(() => useSearchView(), { wrapper: wrap });

    await act(async () => result.current.changeForm(value));
    await act(async () => result.current.goPage("next"));
    await act(async () => result.current.runSearch(value, false));

    await act(async () => pending[0]?.onSuccess?.({ connections: [verbindung("alt")] }));

    expect(result.current.connections).toHaveLength(0);
  });

  test("die langsamere erste Suche ueberschreibt die zweite nicht", async () => {
    pending.length = 0;
    const { result } = renderHook(() => useSearchView(), { wrapper: wrap });

    await act(async () => result.current.changeForm(value));
    await act(async () => result.current.runSearch(value, false));
    await act(async () => result.current.runSearch(value, false));

    expect(pending).toHaveLength(2);

    await act(async () =>
      pending[1]?.onSuccess?.({
        connections: [verbindung("zweit")],
        origin: "zweit",
        destination: "zweit",
      }),
    );
    // Die erste antwortet erst jetzt — sie muss verworfen werden.
    await act(async () =>
      pending[0]?.onSuccess?.({
        connections: [verbindung("erst")],
        origin: "erst",
        destination: "erst",
      }),
    );

    expect(result.current.connections).toHaveLength(1);
    expect(result.current.result?.origin).toBe("zweit");
  });
});
