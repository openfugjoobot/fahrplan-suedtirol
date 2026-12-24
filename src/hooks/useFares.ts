"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { Connection } from "@/domain/connection";
import type { SearchOptions } from "@/domain/searchOptions";
import type { FareTicket } from "@/domain/fare";
import { STORAGE_KEYS, getStoredItem, setStoredItem } from "@/lib/storageKeys";
import { apiGet } from "@/lib/apiClient";
import { appendSearchOptions } from "@/lib/searchOptionParams";

/**
 * Gewaehlter Fahrschein: Art und — beim Suedtirol-Pass — die Stufe.
 * „Pass Flex 3" heisst: Zuzahlung der Kategorie 3.
 */
export interface FareChoice {
  kind: "single" | "day" | "pass" | "family";
  /** Nur bei Pass/Family gesetzt (1–5). */
  stufe?: number | null;
}

const STORAGE_KEY = STORAGE_KEYS.fareTicket;

/** Ohne Wahl: Einzelfahrschein. */
export const DEFAULT_FARE: FareChoice = { kind: "single" };

/** Gespeicherte Wahl lesen. Unbekannte Werte fallen auf den Standard zurueck. */
export function readFareTicket(): FareChoice {
  try {
    const raw = getStoredItem(STORAGE_KEY);
    if (!raw) return DEFAULT_FARE;
    const parsed = JSON.parse(raw) as FareChoice;
    const arten = ["single", "day", "pass", "family"];
    if (!arten.includes(parsed.kind)) return DEFAULT_FARE;
    return { kind: parsed.kind, stufe: parsed.stufe ?? null };
  } catch {
    return DEFAULT_FARE;
  }
}

export function writeFareTicket(choice: FareChoice): void {
  setStoredItem(STORAGE_KEY, JSON.stringify(choice));
}

interface Params {
  connections: Connection[];
  from: string;
  to: string;
  /** Zwischenhalt der Suche; er veraendert die Trefferliste wie die Filter. */
  via?: string | null;
  date: string;
  time: string;
  arrival: boolean;
  /** Dieselben Filter wie die Suche — sonst zeigt `index` auf eine andere Fahrt. */
  options?: SearchOptions;
  locale: Locale;
}

/** Datum nach EFA: `2026-10-27` -> `20261027`, `27.10.2026` -> `20261027`. */
function efaDate(input: string): string {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
  if (iso) return `${iso[1]}${iso[2]}${iso[3]}`;
  const punkt = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(input);
  if (punkt) return `${punkt[3]}${punkt[2]}${punkt[1]}`;
  return input.replaceAll("-", "").replaceAll(".", "").slice(0, 8);
}

/** Uhrzeit nach EFA: `09:02` -> `0902`. */
function efaTime(input: string): string {
  return input.replace(":", "").slice(0, 4);
}

/** Stufe aus dem Ticketnamen: "… Pass Flex - 3" -> 3. */
function stufeVon(name: string): number | null {
  const m = /-\s*(\d+)\s*$/.exec(name);
  return m ? Number(m[1]) : null;
}

/**
 * Holt die Fahrpreise fuer die uebergebenen Verbindungen (in der Praxis: die
 * eine, die in den Details offen ist) und haelt sie lokal.
 */
export function useFares({ connections, from, to, via, date, time, arrival, options, locale }: Params) {
  const [byIndex, setByIndex] = useState<Record<number, FareTicket[]>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (connections.length === 0) {
      setByIndex({});
      return;
    }
    let cancelled = false;
    setLoading(true);
    /*
      Leere Maske heisst „jetzt": im Live-Betrieb haelt die Suchmaske Datum
      und Zeit bewusst nicht fest. Fuer den Fahrpreis wird die Abfahrt der
      jeweiligen Verbindung genommen — sie ist genauer als „jetzt".
    */

    (async () => {
      /*
        Alle Preise gleichzeitig holen: sequenziell wartete jede Anfrage auf
        die vorige, und bei mehreren Verbindungen summierte sich das. `allSettled`
        statt `all`, damit ein fehlgeschlagener Preis die anderen nicht verwirft
        — ein fehlender Preis ist kein Fehler, die Anzeige lässt ihn weg.
      */
      const settled = await Promise.allSettled(
        connections.map(async (_, index) => {
          const query = new URLSearchParams({
            locale,
            from,
            to,
            date: efaDate(date || connections[index]?.legs[0]?.departure?.date || ""),
            time: efaTime(time || connections[index]?.legs[0]?.departure?.planned || ""),
            arrival: arrival ? "1" : "0",
            index: String(index),
          });
          if (via) query.set("via", via);
          appendSearchOptions(query, options);
          const body = await apiGet<{ tickets?: FareTicket[] }>("/api/fares", query, { locale });
          return { index, tickets: body.tickets ?? [] };
        }),
      );
      if (cancelled) return;
      const results: Record<number, FareTicket[]> = {};
      for (const entry of settled) {
        if (entry.status === "fulfilled") results[entry.value.index] = entry.value.tickets;
      }
      setByIndex(results);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [connections, from, to, via, date, time, arrival, options, locale]);

  return { byIndex, loading };
}

/**
 * Passenden Fahrschein fuer die Wahl finden.
 *
 * Reihenfolge: exakte Uebereinstimmung (Art + Stufe), dann dieselbe Art ohne
 * Stufenwuensche, dann der Einzelfahrschein, dann der erste Eintrag. Wertkarten
 * ueberspringen — sie stehen nicht zur Wahl.
 */
export function priceFor(tickets: FareTicket[], choice: FareChoice): FareTicket | null {
  const sichtbar = tickets.filter((ticket) => ticket.kind !== "valuecard");
  if (sichtbar.length === 0) return null;

  const passt = sichtbar.find(
    (ticket) =>
      ticket.kind === choice.kind &&
      (choice.stufe == null || stufeVon(ticket.name) === choice.stufe),
  );
  if (passt) return passt;

  /* Gewaehlte Art gibt es hier nicht (z. B. kein Pass auf dieser Strecke):
     Einzelfahrschein zeigen statt gar nichts. */
  return (
    sichtbar.find((ticket) => ticket.kind === "single") ??
    sichtbar[0] ??
    null
  );
}

/**
 * Betrag in Euro, im Format der aktuellen Sprache.
 *
 * Vorher fest `de-DE`: Auf `/en/timetable` stand „7,00" mit Komma und ohne
 * Waehrung (gemessen 07.12.). `Intl` setzt Trennzeichen, Waehrungssymbol und
 * dessen Position selbst — „7,00 €" auf Deutsch, „€7.00" auf Englisch.
 */
export function formatPrice(value: number, locale: string = "de-DE"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}
