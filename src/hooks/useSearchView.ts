"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Connection } from "@/domain/connection";
import type { Stop } from "@/domain/stop";
import type { SearchFormValue } from "@/components/search/SearchSheet";
import { useConnectionSearch } from "@/hooks/useConnections";
import { useDepartures } from "@/hooks/useDepartures";
import { sortDepartures } from "@/components/departures/departureView";
import { appendUnique } from "@/components/results/appendUnique";
import { PAGE_MINUTES, shiftDateTime } from "@/lib/shiftDateTime";
import { sheetInsetFor, type SheetSnap } from "@/lib/sheetGeometry";
import { localNow } from "@/lib/zone";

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
  /**
   * Letzter bekannter eigener Standort ("lon,lat"). Speist den pulsierenden
   * Punkt auf der Karte — gesetzt beim Start (wenn GPS schon freigegeben ist)
   * und beim Ortungs-Knopf der Suchmaske.
   */
  const [myLocation, setMyLocation] = useState<string | null>(null);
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
  /*
    Beim Start: Abfahrten in der Nähe des eigenen Standorts — **ohne** die
    Suchmaske zu füllen. Läuft parallel zur Formular-Abfrage; sichtbar ist
    immer nur eine: hat das Formular etwas, gewinnt es.
  */
  const startupNearby = useDepartures(null, myLocation, 500, 60, false, {});
  // Kein Start/Ziel gesetzt (ein leeres Formular-Objekt reicht schon als „gesetzt“).
  const showStartupNearby = Boolean(myLocation) && !form?.from && !form?.to;

  /** Gerade sichtbare Abfahrts-Quelle (Formular oder Start-Umkreis). */
  const nearbySource = showStartupNearby ? startupNearby : nearby;
  /** Letzte erfolgreiche Abfahrts-Antwort: Zeitstempel für „vor X s aktualisiert“. */
  const nearbyUpdatedAt = nearbySource.dataUpdatedAt || null;
  /** Neu laden der Abfahrten (Aktualisieren-Knopf im Kopf der Liste). */
  const refetchNearby = nearbySource.refetch;
  const nearbyDepartures = useMemo(
    () => (nearbySource.data ? sortDepartures(nearbySource.data.departures) : []),
    [nearbySource.data],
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
      setSheetInset(sheetInsetFor("full"));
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
   * Früher/Später ohne EFA-Session: neue Suche mit verschobener Abfahrtszeit
   * (siehe PAGE_MINUTES in lib/shiftDateTime — eine Stunde pro Seite).
   */
  const goPage = useCallback(
    (direction: "prev" | "next") => {
      const current = form;
      if (!current?.from || !current.to) return;

      /*
        Gesamtverschiebung ab der Suchzeit rechnen — Datum mit, sonst bliebe
        eine Abfrage um 23:50 auf dem alten Tag stehen und EFA lieferte die
        schon gezeigten Verbindungen noch einmal („Später" tat dann nichts).
      */
      shiftMinutes.current += direction === "next" ? PAGE_MINUTES : -PAGE_MINUTES;
      const shifted = shiftDateTime(current.date, current.time, shiftMinutes.current);

      /*
        Liste leeren: die neue Seite ersetzt die alte. Vorher blieben die alten
        Zeilen stehen, während der neue Treffer (der erste der nächsten Seite)
        angehängt wurde — die Liste sah unverändert aus.
      */
      setExtra([]);
      setSelected(null);
      setActive(null);
      search.mutate(
        {
          from: current.from.id,
          to: current.to.id,
          via: current.via?.id ?? null,
          date: shifted.date.replaceAll("-", ""),
          time: shifted.time.replace(":", ""),
          arrival: current.arrival,
          options: current.options,
        },
        {
          onSuccess: (result) => {
            setExtra(result.connections);
          },
        },
      );
    },
    [form, search],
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
      setSheetInset(sheetInsetFor("peek"));
    }
  }, [form?.to, search]);

  /**
   * Abfahrts-/Standortmodus: es gibt keine Liste, die das Sheet aufziehen
   * könnte — hier soll die Haltestelle sichtbar bleiben, also klein (peek).
   * Die Karte ist damit der Hauptdarsteller, das Sheet die Beilage.
   */
  useEffect(() => {
    const departuresVisible = (Boolean(form?.from) && !form?.to) || showStartupNearby;
    if (!departuresVisible) return;
    setListSnap("peek");
    setSheetInset(sheetInsetFor("peek"));
    // Nur beim Wechsel in den Modus, nicht bei jedem Rerender.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(form?.from) && !form?.to, showStartupNearby]);

  /**
   * Zeile angetippt: Verbindung auf die Karte legen und ihre Details öffnen.
   * Ein Tipp, ein Ergebnis — vorher hing das Detail an einem eigenen Pfeil,
   * und man musste zweimal auf dieselbe Zeile zielen.
   */
  const selectConnection = useCallback((connection: Connection, index: number) => {
    setActive({ connection, index });
    setSelected({ connection, index });
    /*
      Mobil öffnet das Detail klein (peek): die Karte bleibt der Hauptteil des
      Bildschirms. Aufgezogen wird am Griff. Desktop zeigt das Detail ohnehin
      in voller Spaltenhöhe, dort ist die Stufe ohne Wirkung.
    */
    setDetailSnap("peek");
    setListSnap("peek");
    setSheetInset(sheetInsetFor("peek"));
  }, []);

  /**
   * Zurück aus dem Detail: Liste wieder zeigen, Route bleibt auf der Karte.
   * Detail zu, Liste auf peek — mobil ist das der Streifen unten, auf dem
   * Desktop steht die Liste wieder in der Spalte.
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
    setSheetInset(sheetInsetFor("peek"));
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
    setSheetInset(sheetInsetFor("full"));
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
    setSheetInset(sheetInsetFor(snap));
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
    setSheetInset(sheetInsetFor(snap));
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
        setMyLocation(`${lon},${lat}`);
        // Position als eigener Ort: Name "Dein Standort", Koordinaten fuer die Karte.
        const here: Stop = {
          id: `${lon},${lat}`,
          name: "Dein Standort",
          place: "",
          coords: `${lon},${lat}`,
          // Eigenständig markiert: Karte, Suchfeld und Listenkopf zeigen dafür
          // das Ortungs-Symbol statt eines Haltestellen-/Adress-Pins.
          kind: "location",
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
          setSheetInset(sheetInsetFor("peek"));
        }
      } finally {
        setLocating(null);
      }
    },
    [form, runSearch],
  );

  /**
   * Beim Start den eigenen Standort holen — aber nur, wenn die Freigabe schon
   * erteilt ist: ein Berechtigungsdialog beim bloßen Öffnen wäre aufdringlich,
   * und ein Deep-Link (geteilte Haltestelle/Suche) hat Vorrang. Der Punkt auf
   * der Karte bekommt die Position, auch ohne dass gesucht wird.
   */
  useEffect(() => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("stop") || params.get("from") || params.get("to")) return;
    const permissions = navigator.permissions;
    if (!permissions?.query) return;
    let cancelled = false;
    permissions
      .query({ name: "geolocation" })
      .then((status) => {
        if (cancelled || status.state !== "granted") return;
        navigator.geolocation.getCurrentPosition(
          (position) => {
            if (cancelled) return;
            setMyLocation(
              `${position.coords.longitude.toFixed(6)},${position.coords.latitude.toFixed(6)}`,
            );
          },
          () => {},
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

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
    selectConnection,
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
    nearbyFetching: nearbySource.isFetching,
    refetchNearby,
    locating,
    departuresMode,
    showStartupNearby,
    isStopPick,
    myLocation,
    runSearch,
    goPage,
    changeForm,
    collapseAll,
    closeResults,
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
