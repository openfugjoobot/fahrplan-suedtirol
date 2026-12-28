import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, test, vi } from "vitest";
import { withI18n } from "@/i18n/testing";

/*
  Zwei schnelle Klicks auf „Später": die zweite Seite darf nicht von der
  langsameren ersten ueberschrieben werden. `search.data` kommt aus einer
  Mutation, und React Query setzt `data` auch fuer eine aeltere Antwort, die
  spaeter eintrifft.
*/

type Antwort = { onSuccess?: (result: { connections: unknown[] }) => void };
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

describe("useSearchView: Reihenfolge der Seiten", () => {
  test("verwirft die verspaetete Antwort einer ueberholten Seite", () => {
    pending.length = 0;
    const { result } = renderHook(() => useSearchView(), { wrapper: wrap });

    act(() => result.current.changeForm(value));
    act(() => result.current.goPage("next"));
    act(() => result.current.goPage("next"));

    expect(pending).toHaveLength(2);

    // Die ERSTE Anfrage antwortet zuletzt — sie darf nichts mehr schreiben.
    act(() => pending[0]?.onSuccess?.({ connections: [verbindung("alt")] }));
    expect(result.current.connections).toHaveLength(0);

    // Die zweite (aktuelle) Seite kommt an.
    act(() => pending[1]?.onSuccess?.({ connections: [verbindung("neu")] }));
    expect(result.current.connections).toHaveLength(1);
  });

  test("eine neue Suche ueberholt eine laufende Seite", () => {
    pending.length = 0;
    const { result } = renderHook(() => useSearchView(), { wrapper: wrap });

    act(() => result.current.changeForm(value));
    act(() => result.current.goPage("next"));
    // Neue Suche von vorn: die Seite ist nicht mehr aktuell.
    act(() => result.current.runSearch(value, false));

    act(() => pending[0]?.onSuccess?.({ connections: [verbindung("alt")] }));

    expect(result.current.connections).toHaveLength(0);
  });
});
