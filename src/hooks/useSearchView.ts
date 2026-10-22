"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Connection } from "@/domain/connection";
import type { Stop } from "@/domain/stop";
import type { SearchFormValue } from "@/components/search/SearchSheet";
import { useConnectionSearch } from "@/hooks/useConnections";
import { useDepartures } from "@/hooks/useDepartures";
import { sortDepartures } from "@/components/departures/departureView";
import { appendUnique } from "@/components/results/appendUnique";
import { shiftTime } from "@/components/results/shiftTime";
import type { SheetSnap } from "@/components/ui/DragSheet";
import { localNow } from "@/lib/zone";

/** Stufen-Anteile wie in DragSheet (peek 35 %, full 100 %). */
export function snapRatio(snap: SheetSnap): number {
  return snap === "peek" ? 0.35 : 1;
}

/** Verfügbare Sheet-Höhe mobil: Fenster minus Topbar und 56 px Luft. */
export function sheetMaxMobile(): number {
  if (typeof window === "undefined") return 0;
  return Math.max(0, window.innerHeight - 52 - 56);
}

/** Fokus vom Eingabefeld nehmen — schließt mobil die Tastatur. */
function blurActive(): void {
  if (typeof document === "undefined") return;
  const active = document.activeElement as HTMLElement | null;
  if (active && typeof active.blur === "function") active.blur();
}

/**
 * Zustand und Abläufe der Suchansicht: Formular, Treffer, Paging, Abfahrten
 * im Umkreis, Sheet-Stufen. Die Darstellung liegt in `TimetableApp`.
 */
export function useSearchView() {
  const [form, setForm] = useState<SearchFormValue | null>(null);
  /**
   * Zwei Zustände mit Absicht: `active` ist die Verbindung, die auf der Karte
   * liegt (Tipp auf eine Zeile), `selected` die, deren Details offen sind
   * (Tipp auf den Griff rechts). Karte und Detail dürfen auseinanderlaufen.
   */
  const [active, setActive] = useState<{ connection: Connection; index: number } | null>(null);
  const [selected, setSelected] = useState<{ connection: Connection; index: number } | null>(null);
  const [showResult, setShowResult] = useState(false);
  // Beim Start/Neuladen offen; zugeklappt wird sie nach einer Abfrage
  // oder per Kartenklick.
  const [searchCompact, setSearchCompact] = useState(false);
  // Sheets starten immer klein (peek). Aufgezogen wird bewusst: Tipp oder
  // Griff — nicht automatisch, sonst verdeckt das Sheet die Karte.
  const [listSnap, setListSnap] = useState<SheetSnap>("peek");
  const [detailSnap, setDetailSnap] = useState<SheetSnap>("peek");
  const [sheetInset, setSheetInset] = useState(0);
  const [extra, setExtra] = useState<Connection[]>([]);
  const [locating, setLocating] = useState<"start" | "target" | null>(null);
  const shiftMinutes = useRef(0);

  const search = useConnectionSearch();

  // Nur Start gewählt: Abfahrten. Bei gesuchter Haltestelle genau diese,
  // bei Adresse/Straße/POI die Haltestellen im Umkreis der Koordinate.
  const start = form?.from ?? null;
  const isStopPick = Boolean(start) && (!start?.kind || start.kind === "stop");
  const nearby = useDepartures(
    isStopPick ? start?.id ?? null : null,
    isStopPick ? null : start?.coords ?? null,
    500,
    // Eine gewählte Haltestelle: mehr Abfahrten (bis 50 laut API).
    isStopPick ? 50 : 60,
    // „Ankunft" aktiv: statt Abfahrten die Ankünfte anzeigen.
    Boolean(form?.arrival),
    /*
      Derselbe Filter und dieselbe Zeit wie bei den Verbindungen: schaltet man
      „Bus" aus, verschwinden auch die Bus-Abfahrten. Die Maske schickt nach
      jeder Änderung eine neue Abfrage (Trigger), der React-Query-Key enthält
      die Werte.
    */
    {
      modes: form?.options?.modes,
      date: form?.date ? form.date.replace(/-/g, "") : undefined,
      time: form?.time ? form.time : undefined,
    },
  );
  /** Letzte erfolgreiche Abfahrts-Antwort: Zeitstempel für „vor X s aktualisiert“. */
  const nearbyUpdatedAt = nearby.dataUpdatedAt || null;
  /** Neu laden der Abfahrten (Aktualisieren-Knopf im Kopf der Liste). */
  const refetchNearby = nearby.refetch;
  const nearbyDepartures = useMemo(
    () => (nearby.data ? sortDepartures(nearby.data.departures) : []),
    [nearby.data],
  );

  // Abfahrtsmodus: Start gesetzt, Ziel leer.
  const departuresMode = Boolean(form?.from) && !form?.to;
  const base = search.data?.connections ?? [];
  const connections = extra.length ? appendUnique(base, extra) : base;

  const runSearch = useCallback(
    (value: SearchFormValue) => {
      if (!value.from || !value.to) return;
      blurActive();
      setShowResult(true);
      setSelected(null);
      setActive(null);
      /*
        Nach einer Suche: Maske zu, Liste GANZ auf. Die Ergebnisse sind der
        Grund für die Suche — man will sie sehen, nicht erst antippen.
        Sobald eine Verbindung gewählt wird, geht die Liste auf peek zurück.
      */
      setSearchCompact(true);
      setListSnap("full");
      setDetailSnap("peek");
      setSheetInset(Math.round(sheetMaxMobile() * snapRatio("full")));
      // (onTriggered setzt dieselbe Stufe — beide Wege sollen gleich aussehen.)
      setExtra([]);
      shiftMinutes.current = 0;
      search.mutate({
        from: value.from.id,
        to: value.to.id,
        via: value.via?.id ?? null,
        date: value.date.replaceAll("-", ""),
        time: value.time.replace(":", ""),
        arrival: value.arrival,
        options: value.options,
      });
    },
    [search],
  );

  /**
   * Früher/Später ohne EFA-Session: neue Suche mit um 30 Minuten
   * verschobener Abfahrtszeit. „Später" hängt an, „Früher" ersetzt.
   */
  const goPage = useCallback(
    (direction: "prev" | "next") => {
      const current = form;
      if (!current?.from || !current.to) return;

      shiftMinutes.current += direction === "next" ? 30 : -30;
      let baseTime = current.time;
      let remaining = Math.abs(shiftMinutes.current);
      const sign = Math.sign(shiftMinutes.current) || 1;
      while (remaining > 0) {
        const step = Math.min(remaining, 720);
        baseTime = shiftTime(baseTime, sign * step).time;
        remaining -= step;
      }

      setSelected(null);
      search.mutate(
        {
          from: current.from.id,
          to: current.to.id,
          via: current.via?.id ?? null,
          date: current.date.replaceAll("-", ""),
          time: baseTime.replace(":", ""),
          arrival: current.arrival,
          options: current.options,
        },
        {
          onSuccess: (result) => {
            if (direction === "next") {
              const baseList = extra.length ? extra : (search.data?.connections ?? []);
              setExtra(appendUnique(baseList, result.connections));
            } else {
              setExtra(result.connections);
            }
          },
        },
      );
    },
    [form, search, extra],
  );

  /**
   * Formular geändert (Maske, Karte, Verlauf): Auswahl verwerfen, Modus prüfen.
   * Start und Ziel gesetzt: das Sheet öffnet sofort und zeigt die Skizzenkarte,
   * bis die Verbindungen da sind — nicht erst, wenn die Antwort eintrifft.
   */
  const changeForm = useCallback((value: SearchFormValue) => {
    const hadTarget = Boolean(form?.to);
    setForm(value);
    setSelected(null);
    setActive(null);
    setShowResult(Boolean(value.to) || (value.to === null && Boolean(value.from)));

    /*
      Ziel gelöscht: die Route gehört zur alten Abfrage und wäre gelogen.
      Weg damit — die Karte zeigt dann wieder die Abfahrts-Haltestelle
      (Abfahrtsmodus), zentriert und näher herangezoomt.
    */
    if (hadTarget && !value.to) {
      setExtra([]);
      search.reset();
      setListSnap("peek");
      setDetailSnap("peek");
      setSheetInset(Math.round(sheetMaxMobile() * snapRatio("peek")));
    }
  }, [form?.to, search]);

  /**
   * X: Suche verwerfen — Formular leeren, Ergebnisse weg, Sheets schließen.
   * Danach steht die Suchmaske offen und leer da, als wäre nichts gewesen.
   */
  const clearSearch = useCallback(() => {
    setForm(null);
    setSelected(null);
    setActive(null);
    setShowResult(false);
    setExtra([]);
    shiftMinutes.current = 0;
    setListSnap("peek");
    setDetailSnap("peek");
    setSheetInset(Math.round(sheetMaxMobile() * snapRatio("peek")));
    setSearchCompact(false);
    search.reset();
  }, [search]);

  /**
   * Abfahrts-/Standortmodus: es gibt keine Liste, die das Sheet aufziehen
   * könnte — hier soll die Haltestelle sichtbar bleiben, also klein (peek).
   * Die Karte ist damit der Hauptdarsteller, das Sheet die Beilage.
   */
  useEffect(() => {
    const departuresMode = Boolean(form?.from) && !form?.to;
    if (!departuresMode) return;
    setListSnap("peek");
    setSheetInset(Math.round(sheetMaxMobile() * snapRatio("peek")));
    // Nur beim Wechsel in den Modus, nicht bei jedem Rerender.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(form?.from) && !form?.to]);

  /**
   * Zeile angetippt: Verbindung auf die Karte legen, Details bleiben zu.
   * Danach geht die Liste zurück auf peek — die Karte ist der Blickfang, die
   * Liste wartet unten als Griff. Das Aufziehen des Sheets durch denselben
   * Tipp wird damit wieder rückgängig gemacht.
   */
  const selectConnection = useCallback((connection: Connection, index: number) => {
    setActive({ connection, index });
    /*
      Zeile antippen heißt: diese Verbindung auf der Karte zeigen — sonst
      nichts. Die Details öffnen sich ausschließlich über den Pfeil; vorher
      blieben sie mobil über der Liste stehen, wenn man schon eine Verbindung
      offen hatte.
    */
    setSelected(null);
    setDetailSnap("peek");
    setListSnap("peek");
    setSheetInset(Math.round(sheetMaxMobile() * snapRatio("peek")));
  }, []);

  /**
   * Details dieser Verbindung öffnen (Karte folgt mit) — Desktop über den
   * Pfeil, mobil über die Zeile selbst.
   */
  const openConnection = useCallback((connection: Connection, index: number) => {
    setActive({ connection, index });
    setSelected({ connection, index });
    /*
      Mobil öffnet das Detail klein (peek): die Karte bleibt der Hauptteil des
      Bildschirms, die Liste darunter ist zugeklappt. Aufgezogen wird bewusst
      am Griff — sonst verdeckt ein Tipp sofort die halbe Karte.
    */
    setDetailSnap("peek");
  }, []);

  /**
   * Zurück aus dem Detail: Liste wieder zeigen, Route bleibt auf der Karte.
   * Mobil liegt das Detail dabei über der Liste, deshalb geht es nicht auf
   * „peek" zurück (dann bliebe es sichtbar über einer Liste, die man kaum
   * sieht), sondern wird geschlossen.
   */
  const backToList = useCallback(() => {
    setSelected(null);
    setDetailSnap("peek");
  }, []);

  /** Kartenklick: Suche zuklappen, beide Sheets klein. */
  const collapseAll = useCallback(() => {
    setSearchCompact(true);
    setListSnap("peek");
    setDetailSnap("peek");
  }, []);

  /**
   * X in Liste/Abfahrten: nur das Sheet schließen. Das Formular bleibt
   * stehen, damit man denselben Suchbegriff sofort wieder öffnen kann —
   * vorher leerte `clearSearch` alles, und man musste neu tippen.
   */
  const closeResults = useCallback(() => {
    setSelected(null);
    setActive(null);
    setShowResult(false);
    setListSnap("peek");
    setDetailSnap("peek");
    setSheetInset(Math.round(sheetMaxMobile() * snapRatio("peek")));
  }, []);

  /** Tipp auf die Maske: aufklappen, Sheets klein, damit nichts überdeckt. */
  const expandSearch = useCallback(() => {
    setSearchCompact(false);
    setListSnap("peek");
    setDetailSnap("peek");
  }, []);

  /**
   * Tipp auf ein kleines Sheet: ganz auf, Suche zu.
   * Gibt zurück, ob das Sheet dabei aufgezogen wurde.
   */
  const raiseList = useCallback(() => {
    if (listSnap !== "peek") return false;
    setSearchCompact(true);
    setListSnap("full");
    setSheetInset(Math.round(sheetMaxMobile() * snapRatio("full")));
    return true;
  }, [listSnap]);

  const raiseDetail = useCallback(() => {
    if (detailSnap !== "peek") return false;
    setSearchCompact(true);
    setDetailSnap("full");
    return true;
  }, [detailSnap]);

  /** Sheet-Stufe geändert: Karten-Inset für die Routen-Zentrierung nachziehen. */
  const onSnapChange = useCallback((snap: SheetSnap) => {
    setSheetInset(Math.round(sheetMaxMobile() * snapRatio(snap)));
  }, []);

  /**
   * Nutzer hat am Griff gezogen: Stufe übernehmen und Inset nachziehen.
   * Die Liste ist das Sheet, das die Karte unten begrenzt — auch wenn das
   * Detail darüber liegt, ist ihre Kante die untere für die Karte.
   */
  const settleList = useCallback(
    (snap: SheetSnap) => {
      setListSnap(snap);
      onSnapChange(snap);
    },
    [onSnapChange],
  );

  const settleDetail = useCallback((snap: SheetSnap) => {
    setDetailSnap(snap);
  }, []);

  /** Abfrage ausgelöst (auch nur Start): Maske zu, Liste klein (peek). */
  /**
   * Abfrage ausgelöst (automatisch nach Eingabe, Enter oder GPS): Maske zu.
   * Mit Ziel öffnet die Liste GANZ (Ergebnisse sind der Zweck der Suche),
   * nur beim Start allein bleibt sie klein, damit die Karte sichtbar ist.
   */
  const onTriggered = useCallback((withTarget: boolean) => {
    blurActive();
    setSearchCompact(true);
    setShowResult(true);
    const snap: SheetSnap = withTarget ? "full" : "peek";
    setListSnap(snap);
    setSheetInset(Math.round(sheetMaxMobile() * snapRatio(snap)));
  }, []);

  /**
   * GPS-Knopf in einem Feld: Position holen, als Standort eintragen und die
   * Abfrage sofort ausloesen — unten erscheinen die Abfahrten (bzw. beim Ziel
   * die Verbindungen ab dieser Position).
   */
  const locate = useCallback(
    async (kind: "start" | "target") => {
      if (typeof navigator === "undefined" || !navigator.geolocation) return;
      setLocating(kind);
      try {
        const position = await new Promise<GeolocationPosition | null>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve(pos),
            () => resolve(null),
            { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
          );
        });
        if (!position) return;

        const lon = position.coords.longitude.toFixed(6);
        const lat = position.coords.latitude.toFixed(6);
        // Position als eigener Ort: Name "Dein Standort", Koordinaten fuer die Karte.
        const here: Stop = {
          id: `${lon},${lat}`,
          name: "Dein Standort",
          place: "",
          coords: `${lon},${lat}`,
          kind: "address",
        };

        const current = form;
        const now = localNow();
        const next: SearchFormValue = {
          from: kind === "start" ? here : (current?.from ?? null),
          to: kind === "target" ? here : (current?.to ?? null),
          via: current?.via ?? null,
          date: current?.date ?? now.date,
          time: current?.time ?? now.time,
          arrival: current?.arrival ?? false,
          options: current?.options ?? {},
        };

        setForm(next);
        setSelected(null);
        setActive(null);
        blurActive();

        if (next.from && next.to) {
          runSearch(next);
        } else if (next.from) {
          // Nur Start: Abfahrten rund um die Position, Maske zu, Liste klein.
          setShowResult(true);
          setSearchCompact(true);
          setListSnap("peek");
          setSheetInset(Math.round(sheetMaxMobile() * snapRatio("peek")));
        }
      } finally {
        setLocating(null);
      }
    },
    [form, runSearch],
  );

  /** Haltestelle aus dem Karten-Popup übernehmen. */
  const setStop = useCallback((kind: "start" | "target", stop: { id: string; name: string; place?: string; lon: number; lat: number }) => {
    const picked: Stop = { id: stop.id, name: stop.name, place: stop.place, coords: `${stop.lon},${stop.lat}` };
    const now = localNow();
    setForm((current) => ({
      from: kind === "start" ? picked : (current?.from ?? null),
      to: kind === "target" ? picked : (current?.to ?? null),
      via: current?.via ?? null,
      date: current?.date ?? now.date,
      time: current?.time ?? now.time,
      arrival: current?.arrival ?? false,
      options: current?.options ?? {},
    }));
  }, []);

  return {
    form,
    active,
    selected,
    setSelected,
    selectConnection,
    openConnection,
    backToList,
    showResult,
    setShowResult,
    searchCompact,
    listSnap,
    detailSnap,
    sheetInset,
    connections,
    search,
    nearbyDepartures,
    nearbyUpdatedAt,
    nearbyFetching: nearby.isFetching,
    refetchNearby,
    locating,
    departuresMode,
    isStopPick,
    runSearch,
    goPage,
    changeForm,
    collapseAll,
    closeResults,
    clearSearch,
    expandSearch,
    raiseList,
    raiseDetail,
    locate,
    onSnapChange,
    settleList,
    settleDetail,
    onTriggered,
    setStop,
  };
}
