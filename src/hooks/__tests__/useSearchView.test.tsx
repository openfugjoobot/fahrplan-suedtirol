import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, test } from "vitest";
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
