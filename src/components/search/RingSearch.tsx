"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Stop } from "@/domain/stop";
import { MAX_FAVORITES, storage } from "@/lib/storage";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { useT } from "@/i18n/provider";
import { cn } from "@/lib/cn";
import { useBackLayer } from "@/hooks/useBackLayer";
import { useVisualViewportHeight } from "@/hooks/useVisualViewportHeight";
import { localNow } from "@/lib/zone";
import type { SearchOptions } from "@/domain/searchOptions";
import { buildRingNodes } from "./ringNodes";
import { RingStage, RING_HERE_ID } from "./RingStage";
import { FilterControls } from "./FilterControls";
import { ModeButtons } from "./ModeButtons";
import { DEFAULT_FILTERS, activeFilterCount } from "./filters";
import { StopCombobox } from "./StopCombobox";

/** Vor dem ersten Bild messen, ohne beim Server-Rendern zu warnen. */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/** Höchstens so viele Favoriten stehen am Ring (plus eigene Mitte). */
const RING_MAX = 5;

/* Favoriten sofort beim erneuten Einhängen (Wechsel von der Maske) — sonst
   fehlen die Ring-Kreise im ersten Frame und die Karte springt in der Höhe. */
let ringFavoritesCache: Stop[] | null = null;

/** Welche Art von Suche das Dropdown der Schnellwahl gerade anbietet. */
type PickerMode = "search" | "favorite";

/** Was die Schnellwahl an Suchoptionen mitgibt (wie die Maske). */
export interface RingSearchMeta {
  date: string;
  time: string;
  arrival: boolean;
  options: SearchOptions;
}

export interface RingSearchProps {
  /** Eigener Standort als Ort; ohne ihn gibt es keine Mitte. */
  here: Stop | null;
  /**
   * Escape verlässt den Ring und zeigt wieder die Suchmaske. Umgeschaltet
   * wird sonst in den Einstellungen.
   */
  onShowMask: () => void;
  onSearch: (from: Stop, to: Stop, meta: RingSearchMeta) => void;
  /** Mitte noch unbekannt: erneut orten (auch die Berechtigung wird erneut angefragt). */
  onLocateHere?: () => void;
  /** Ortung ist gescheitert (Zeitlimit, Berechtigung entzogen). */
  locationError?: boolean;
  /** Doppeltipp auf einen Kreis: Abfahrten von dort anzeigen. */
  onDepartures?: (stop: Stop, meta: RingSearchMeta) => void;
  /** Die Halte der angezeigten Suche. */
  fromId?: string | null;
  toId?: string | null;
  /** Start und Ziel der angezeigten Suche als Halt. */
  fromStop?: Stop | null;
  toStop?: Stop | null;
  /** Zugeklappt (wenn eine Suche angezeigt wird): Kreise in einer Zeile. */
  compact: boolean;
  /** Leiste antippen: Ring wieder aufklappen. */
  onExpand: () => void;
  /** Uhrzeit- oder Filterfeld aufgeklappt bzw. wieder zu. */
  onTrayOpen?: (open: boolean) => void;
  /** Suchfeld (Lupe/Plus) offen bzw. wieder zu. */
  onPickerOpen?: (open: boolean) => void;
  /** Doppelklick auf eine leere Stelle des Rings: zur Suchmaske wechseln. */
  onSwitchMode?: () => void;
  /** Verkehrsmittelfilter umgeschaltet. */
  onOptionsChange?: (meta: RingSearchMeta) => void;
}

/**
 * Schnellwahl: Start und Ziel bequem per Ziehen (oder Antippen) wählen.
 * Nimmt den Platz der normalen Suchmaske ein (umschaltbar, Zustand gemerkt).
 * Die Bühne selbst steht in `RingStage` und wird mit der Landing Page geteilt;
 * hier liegen nur die Auskunft-spezifischen Teile: Favoriten, Suchfeld,
 * Uhrzeit und Filter.
 */
export function RingSearch({
  here,
  onShowMask,
  onSearch,
  onDepartures,
  onLocateHere,
  locationError = false,
  fromId,
  toId,
  fromStop = null,
  toStop = null,
  compact,
  onExpand,
  onTrayOpen,
  onPickerOpen,
  onSwitchMode,
  onOptionsChange,
}: RingSearchProps) {
  const t = useT();
  const [favorites, setFavorites] = useState<Stop[]>(
    () => ringFavoritesCache ?? (typeof window === "undefined" ? [] : storage.favorites()),
  );
  const [picker, setPicker] = useState<PickerMode | null>(null);
  /**
   * Sichtbare Höhe ohne Tastatur und die daraus gerechnete Obergrenze der
   * Vorschlagsliste. `null` = unbekannt (kein `visualViewport`, z. B. in
   * jsdom); dann gilt der CSS-Rückfall aus `--suggest-max`.
   */
  const viewportHeight = useVisualViewportHeight();
  const [listMax, setListMax] = useState<number | null>(null);
  /** Start, der beim Öffnen des Suchfelds schon gewählt war. */
  const [pickerSourceId, setPickerSourceId] = useState<string | null>(null);
  /**
   * Über die Lupe gewählter Halt: nur Komponenten-State, kein Favorit. Er
   * steht als normale Kugel am Ring und verschwindet nach Moduswechsel,
   * Neuladen oder langem Halten (Minus) wieder.
   */
  const [tempStop, setTempStop] = useState<Stop | null>(null);
  /*
    Dieselben Suchoptionen wie die Maske, direkt in der Karte unter dem
    Hinweis: Verkehrsmittel, Uhrzeit, Abfahrt/Ankunft, Filter. Gespeichert
    wird unter denselben Schlüsseln (`fahrplan:modes/filters`).
  */
  const [modes, setModes] = useState<Array<"train" | "bus" | "cable">>(["train", "bus", "cable"]);
  const [modesReady, setModesReady] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [manualDate, setManualDate] = useState(false);
  const [manualTime, setManualTime] = useState(false);
  const [arrival, setArrival] = useState(false);
  const [filters, setFilters] = useState<SearchOptions>(DEFAULT_FILTERS);
  const [showWhen, setShowWhen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const pickerPanelRef = useRef<HTMLDivElement | null>(null);
  const onShowMaskRef = useRef(onShowMask);
  onShowMaskRef.current = onShowMask;
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;
  const onDeparturesRef = useRef(onDepartures);
  onDeparturesRef.current = onDepartures;
  const pickerRef = useRef<PickerMode | null>(null);
  pickerRef.current = picker;

  // Suchoptionen der Maske übernehmen und Änderungen dort ablegen.
  useEffect(() => {
    const gespeicherteModi = storage.modes();
    if (gespeicherteModi && gespeicherteModi.length > 0) setModes(gespeicherteModi);
    setFilters(storage.filters() ?? DEFAULT_FILTERS);
    setModesReady(true);
  }, []);
  useEffect(() => {
    if (!modesReady) return;
    storage.setModes(modes);
  }, [modes, modesReady]);

  // „jetzt": Datum/Uhrzeit live, solange nichts von Hand gesetzt ist.
  useEffect(() => {
    const tick = () => {
      const jetzt = localNow();
      if (!manualDate) setDate(jetzt.date);
      if (!manualTime) setTime(jetzt.time);
    };
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [manualDate, manualTime]);

  /** Was die Suche mitbekommt: leere Zeit heißt „jetzt" (die API setzt ein). */
  const searchMeta = (): RingSearchMeta => ({
    date: manualDate ? date : "",
    time: manualTime ? time : "",
    arrival,
    options: { ...filters, modes },
  });

  useEffect(() => {
    ringFavoritesCache = favorites;
  }, [favorites]);

  // Halte frisch aus dem Speicher lesen — nur Favoriten, nicht der Verlauf.
  useEffect(() => {
    setFavorites(storage.favorites());
  }, [here?.id]);

  /*
    Die Halte am Ring: Favoriten plus die temporäre Kugel aus der Lupe. Der
    Temp-Halt steht am Ende; bei vollem Ring (fünf Halte) weicht der fünfte
    Favorit, damit die Temp-Kugel sichtbar bleibt.
  */
  const nodes = useMemo(() => {
    const basis = buildRingNodes(favorites, here?.id ?? null);
    if (!tempStop || tempStop.id === here?.id) return basis;
    const ohneTemp = basis.filter((node) => node.id !== tempStop.id);
    if (ohneTemp.length >= RING_MAX) {
      return [...ohneTemp.slice(0, RING_MAX - 1), tempStop];
    }
    return [...ohneTemp, tempStop];
  }, [favorites, here?.id, tempStop]);
  /**
   * Lupe: immer da, auch bei fünf Favoriten. Plus („Neuer Favorit") nur
   * aufgeklappt und solange einer der insgesamt sechs äußeren Plätze frei
   * bleibt.
   */
  const canAdd = !compact && nodes.length < RING_MAX;

  /*
    Liste auf die sichtbare Höhe begrenzen: vom unteren Feldrand bis 16 px
    über der Tastatur. Ohne das lagen die unteren Treffer auf dem Telefon
    hinter der Tastatur — iOS verkleinert das Layout-Viewport nicht.
  */
  useIsoLayoutEffect(() => {
    if (!picker) {
      setListMax(null);
      return;
    }
    const feld = pickerPanelRef.current?.querySelector<HTMLInputElement>("input");
    const unten = feld?.getBoundingClientRect().bottom ?? 0;
    if (!viewportHeight || unten <= 0) return;
    // Mindestens 160 px: darunter ist die Liste nicht mehr benutzbar.
    setListMax(Math.max(160, Math.round(viewportHeight - unten - 16)));
  }, [picker, viewportHeight]);

  /*
    Escape schließt zuerst das Suchfeld und dann die Schnellwahl. Das
    Info-Popover schließt `RingStage` selbst.
  */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (pickerRef.current) {
        setPicker(null);
        setPickerSourceId(null);
        return;
      }
      onShowMaskRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  /*
    Suchfeld fokussieren, sobald die Auswahl aufgeht: auf dem Telefon öffnet
    das die Tastatur.
  */
  useEffect(() => {
    if (!picker) return;
    const timer = window.setTimeout(() => {
      pickerPanelRef.current?.querySelector<HTMLInputElement>("input")?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [picker]);

  /*
    Uhrzeit oder Filter offen: die Karte wird hoch, die Sheets unten müssen
    weg. Beim Verlassen des Rings wird zurückgesetzt.
  */
  const trayOpen = showWhen || showFilters;
  const trayRef = useRef(onTrayOpen);
  trayRef.current = onTrayOpen;
  useEffect(() => {
    trayRef.current?.(trayOpen);
  }, [trayOpen]);
  useEffect(() => () => trayRef.current?.(false), []);

  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  /*
    Ist der Halt der eigene Standort? Die Mitte heißt intern `__here__`, in
    der Suche steht aber die GPS-Kennung (`here.id`) — beides muss zählen.
  */
  const isHere = (id: string | null | undefined): boolean =>
    id != null && (id === RING_HERE_ID || (here?.id != null && id === here.id));
  const resolve = (id: string): Stop | null =>
    isHere(id)
      ? here
      : byId.get(id) ?? (fromStop?.id === id ? fromStop : toStop?.id === id ? toStop : null);

  /** Start und Ziel der angezeigten Suche — Grundlage jeder neuen Suche. */
  const aktuelleSuche = (): { from: Stop; to: Stop } | null => {
    const from = fromStop ?? (fromId ? resolve(fromId) : null);
    const to = toStop ?? (toId ? resolve(toId) : null);
    if (!from || !to || from.id === to.id) return null;
    return { from, to };
  };

  /*
    Aufgeklapptes Feld (Uhrzeit oder Filter) wieder zuklappen, sobald die
    letzte Änderung durch ist. Solange es offen bleibt, sind die Blätter
    unten ausgeblendet — die neue Suche lief zwar, war aber unsichtbar. Die
    kurze Verzögerung lässt mehrere Filtertipps und das Tippen der Uhrzeit
    zu. Ohne angezeigte Suche bleibt alles offen.
  */
  const trayTimerRef = useRef<number | null>(null);
  const trayZuklappen = () => {
    if (!aktuelleSuche()) return;
    if (trayTimerRef.current != null) window.clearTimeout(trayTimerRef.current);
    trayTimerRef.current = window.setTimeout(() => {
      trayTimerRef.current = null;
      setShowWhen(false);
      setShowFilters(false);
    }, 700);
  };
  useEffect(() => () => {
    if (trayTimerRef.current != null) window.clearTimeout(trayTimerRef.current);
  }, []);

  /*
    Zugeklappte Schnellwahl (Zeile): dort gibt es kein Feld mehr. Ohne das
    Zurücksetzen blieb `onTrayOpen(true)` stehen, obwohl nichts mehr offen
    war — die Blätter unten blieben unsichtbar.
  */
  useEffect(() => {
    if (!compact) return;
    setShowWhen(false);
    setShowFilters(false);
  }, [compact]);

  /*
    Datum, Uhrzeit, „jetzt" oder Abfahrt/Ankunft geändert: hängt eine
    Verbindung am Ring, wird sie damit neu gesucht. Ohne angezeigte Suche
    gibt es nichts zu suchen — die Werte gelten dann für die nächste Wahl.
    Der Live-Tick der Uhr zählt nicht: `manualDate`/`manualTime` stehen dabei
    unverändert auf false.
  */
  const whenSignatur = `${manualDate ? date : ""}|${manualTime ? time : ""}|${arrival}`;
  const letzteWhen = useRef<string | null>(null);
  useEffect(() => {
    if (letzteWhen.current === null) {
      letzteWhen.current = whenSignatur;
      return;
    }
    if (letzteWhen.current === whenSignatur) return;
    letzteWhen.current = whenSignatur;
    const suche = aktuelleSuche();
    if (!suche) return;
    onSearchRef.current(suche.from, suche.to, searchMeta());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [whenSignatur]);

  /** Suchfeld öffnen und den schon gewählten Start merken. */
  function openPicker(mode: PickerMode, sourceId: string | null) {
    setPickerSourceId(sourceId);
    setPicker(mode);
  }

  /** Suchfeld schließen (Tipp daneben oder X in der Titelzeile). */
  function closePicker() {
    setPicker(null);
    setPickerSourceId(null);
  }

  /*
    Das offene Suchfeld ist eine eigene Ebene: Android-Zurück schließt es,
    statt die ganze Schnellwahl zu verlassen.
  */
  useBackLayer("schnellwahl-suche", picker !== null, closePicker);

  /*
    Der Modus-Indikator am Kartenfuß weicht, solange das Feld offen ist: ein
    Wechsel würde die laufende Eingabe verwerfen.
  */
  const pickerOpenRef = useRef(onPickerOpen);
  pickerOpenRef.current = onPickerOpen;
  useEffect(() => {
    pickerOpenRef.current?.(picker !== null);
  }, [picker]);
  useEffect(() => () => pickerOpenRef.current?.(false), []);

  /**
   * Halt aus dem Plus-Dropdown übernehmen: als Favorit merken und die Auswahl
   * schließen. Kam der Aufruf vom Ziehen auf das Plus, wird der Halt gleich
   * als Ziel gesucht.
   */
  const addFavorite = (stop: Stop) => {
    const schonFavorit = favorites.some((entry) => entry.id === stop.id);
    if (!schonFavorit && favorites.length < MAX_FAVORITES) {
      setFavorites(storage.toggleFavorite(stop));
    }
    const source = pickerSourceId ? resolve(pickerSourceId) : null;
    closePicker();
    if (source && source.id !== stop.id) onSearchRef.current(source, stop, searchMeta());
  };

  /**
   * Halt aus dem Lupe-Dropdown: temporär als Kugel anlegen (kein Favorit) und
   * — wenn schon ein Start gewählt war — sofort dorthin suchen.
   */
  const adoptSearchStop = (stop: Stop) => {
    const bekannt =
      stop.id === here?.id ||
      favorites.some((entry) => entry.id === stop.id) ||
      nodes.some((node) => node.id === stop.id);
    if (!bekannt) setTempStop(stop);
    const source = pickerSourceId ? resolve(pickerSourceId) : null;
    closePicker();
    if (!source || source.id === stop.id) return;
    /*
      Direkt suchen statt über `RingStage`: die neue Temp-Kugel steht erst
      nach dem nächsten Render in `nodes`, `resolve` fände sie noch nicht.
    */
    onSearchRef.current(source, stop, searchMeta());
  };

  /** Auswahl aus dem Suchfeld je nach Modus: Favorit oder Temp-Kugel. */
  const pickStop = (stop: Stop) => {
    if (picker === "favorite") addFavorite(stop);
    else adoptSearchStop(stop);
  };

  /*
    Suchfeld offen: ein Tipp irgendwo daneben schließt es wieder. Ausgenommen
    sind das Feld selbst samt Vorschlagsliste und die beiden Aktionskugeln,
    die das Feld umschalten.
  */
  useEffect(() => {
    if (!picker) return;
    const daneben = (event: PointerEvent) => {
      const ziel = event.target as HTMLElement | null;
      if (!ziel) return;
      if (pickerPanelRef.current?.contains(ziel)) return;
      if (ziel.closest("[data-add], [data-search]")) return;
      closePicker();
    };
    document.addEventListener("pointerdown", daneben);
    return () => document.removeEventListener("pointerdown", daneben);
  }, [picker]);

  /**
   * Favorit entfernen (Minus am markierten Kreis). Die Temp-Kugel der Lupe
   * verschwindet nur aus dem State — sie liegt nie im Favoritenspeicher.
   */
  const removeNode = (stop: Stop) => {
    if (tempStop?.id === stop.id) setTempStop(null);
    else setFavorites(storage.toggleFavorite(stop));
  };

  const handleSearch = (from: Stop, to: Stop) => {
    onSearchRef.current(from, to, searchMeta());
  };

  const handleDepartures = (stop: Stop) => {
    onDeparturesRef.current?.(stop, searchMeta());
  };

  const pickerPanel = picker ? (
    <div
      ref={pickerPanelRef}
      data-ring-picker-panel=""
      data-picker={picker}
      data-testid="ring-picker-menu"
      /*
        `--suggest-max` kommt aus `useVisualViewportHeight`: die Liste endet
        16 px über der Tastatur. Ohne `visualViewport` gilt der Wert aus
        `tokens.css`.
      */
      style={listMax ? ({ "--suggest-max": `${listMax}px` } as CSSProperties) : undefined}
      className="relative rounded-[10px] bg-[var(--surface)]"
    >
      {/*
        Titelzeile statt unsichtbarem Modus: Vorher unterschieden sich Lupe
        und Plus nur durch ein Datenattribut — man sah nicht, ob die Auswahl
        nur als Kugel erscheint oder gespeichert wird.
      */}
      <div className="flex items-center gap-1 pl-1 pr-2 pt-1">
        {/*
          Zurück-Pfeil links statt eines zweiten X rechts: das Lösch-X im Feld
          sitzt ebenfalls rechts, zwei X untereinander luden zum Vertippen ein.
        */}
        <IconButton
          icon="arrow-left"
          size="md"
          label={t("ring.pickerBack")}
          onClick={closePicker}
        />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--ink)]">
          {t(picker === "search" ? "ring.search" : "ring.add")}
        </p>
      </div>
      <StopCombobox
        label={t(picker === "search" ? "ring.search" : "ring.add")}
        name="ring-picker"
        placeholder={t("ring.searchField")}
        value={null}
        onChange={(stop) => {
          if (stop) pickStop(stop);
        }}
        onFavoriteToggle={() => setFavorites(storage.favorites())}
        /* Liste im Kartenfluss: die Karte wächst mit den Treffern. */
        inline
        bare
      />
    </div>
  ) : null;

  const footer = (
    <>
      {/*
        Dieselbe Leiste wie in der Maske: Verkehrsmittel, Uhrzeit (inline)
        und Filter (inline). Ohne Trennlinie: die Maske hat dort auch keine,
        und der Abstand reicht als Absatz.
      */}
      <div className="mt-3 flex flex-nowrap items-center gap-1">
        <ModeButtons
          modes={modes}
          onChange={(next) => {
            setModes(next);
            // Wie in der Maske: Filter ändern heißt neu suchen.
            onOptionsChange?.({ ...searchMeta(), options: { ...filters, modes: next } });
            trayZuklappen();
          }}
        />
        <button
          type="button"
          onClick={() => {
            const next = !showWhen;
            setShowWhen(next);
            if (next) setShowFilters(false);
          }}
          aria-expanded={showWhen}
          className={cn(
            "ml-auto flex h-11 min-w-0 shrink items-center gap-1 rounded-[var(--radius-pill)] px-1.5 text-sm transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)] md:h-9",
            time
              ? "bg-[var(--brand-soft)] font-medium text-[var(--brand-strong)]"
              : "border border-[var(--line)] text-[var(--ink-muted)]",
          )}
        >
          <Icon name="clock" size={16} className="shrink-0" />
          <span className="truncate">{manualTime ? time : t("search.now")}</span>
          <span className="sr-only">{t("search.chooseTime")}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            const next = !showFilters;
            setShowFilters(next);
            if (next) setShowWhen(false);
          }}
          aria-expanded={showFilters}
          aria-label={
            activeFilterCount({ ...filters, modes })
              ? `${t("search.filter")}, ${activeFilterCount({ ...filters, modes })}`
              : t("search.filter")
          }
          /* Gleiche Größe wie in der Maske. */
          className="relative grid size-11 shrink-0 md:size-9 place-items-center rounded-[var(--radius-pill)] border border-[var(--line)] text-[var(--ink-muted)]"
        >
          <Icon name="filter" size={16} />
          {activeFilterCount({ ...filters, modes }) ? (
            <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-[var(--brand)] px-1 text-xs font-bold leading-4 text-[var(--on-line)] tabular">
              {activeFilterCount({ ...filters, modes })}
            </span>
          ) : null}
        </button>
      </div>

      {showWhen ? (
        <div className="mt-2 flex flex-col gap-2 rounded-[var(--radius-field)] bg-[var(--canvas)] p-2">
          <div className="flex gap-2">
            <input
              type="date"
              name="ring-date"
              aria-label={t("search.date")}
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                setManualDate(true);
                trayZuklappen();
              }}
              className="h-9 min-w-0 flex-1 rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] px-2 text-sm text-[var(--ink)]"
            />
            <input
              type="time"
              name="ring-time"
              aria-label={arrival ? t("search.arrivalTime") : t("search.departureTime")}
              value={time}
              onChange={(event) => {
                setTime(event.target.value);
                setManualTime(true);
                trayZuklappen();
              }}
              className="h-9 w-24 shrink-0 rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] px-2 text-sm text-[var(--ink)]"
            />
            <button
              type="button"
              onClick={() => {
                setManualDate(false);
                setManualTime(false);
              }}
              aria-label={t("search.resetNow")}
              title={t("search.resetNow")}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-field)] border border-[var(--line)] text-[var(--ink-muted)] hover:bg-[var(--surface)]"
            >
              <Icon name="rotate-ccw" size={15} />
            </button>
          </div>
          <div className="flex gap-1" role="group" aria-label={t("search.depArrAria")}>
            <button
              type="button"
              onClick={() => {
                setArrival(false);
                trayZuklappen();
              }}
              aria-pressed={!arrival}
              className={
                !arrival
                  ? "h-9 flex-1 rounded-[var(--radius-pill)] border border-[var(--brand)] bg-[var(--brand-soft)] px-2 text-sm font-semibold text-[var(--brand-strong)]"
                  : "h-9 flex-1 rounded-[var(--radius-pill)] border border-[var(--line)] px-2 text-sm text-[var(--ink-muted)]"
              }
            >
              {t("search.departure")}
            </button>
            <button
              type="button"
              onClick={() => {
                setArrival(true);
                trayZuklappen();
              }}
              aria-pressed={arrival}
              className={
                arrival
                  ? "h-9 flex-1 rounded-[var(--radius-pill)] border border-[var(--brand)] bg-[var(--brand-soft)] px-2 text-sm font-semibold text-[var(--brand-strong)]"
                  : "h-9 flex-1 rounded-[var(--radius-pill)] border border-[var(--line)] px-2 text-sm text-[var(--ink-muted)]"
              }
            >
              {t("search.arrival")}
            </button>
          </div>
        </div>
      ) : null}

      {showFilters ? (
        /*
          Die Schnellwahl behaelt den vh-Deckel: ihre Hoehe gibt die runde
          Buehne vor, ein Schrumpfen des Feldes waere hier nicht erklaerbar.
          (Die Maske laesst das Filterfeld dagegen in den Restplatz wachsen,
          siehe `SearchSheet`.) Am Desktop 240px fuer beide.
        */
        <div className="mt-2 max-h-[25vh] overflow-y-auto overscroll-contain rounded-[var(--radius-field)] bg-[var(--canvas)] p-2 md:max-h-[240px]">
          <FilterControls
            value={filters}
            onChange={(next) => {
              const mitModi = { ...next, modes };
              setFilters(mitModi);
              storage.setFilters(mitModi);
              /*
                Wie in der Maske: Filter ändern heißt neu suchen. Hier fehlte
                der Aufruf — die Wahl galt erst bei der nächsten Verbindung.
              */
              onOptionsChange?.({
                date: manualDate ? date : "",
                time: manualTime ? time : "",
                arrival,
                options: mitModi,
              });
              trayZuklappen();
            }}
          />
        </div>
      ) : null}
    </>
  );

  return (
    <div className="relative z-40 flex w-full justify-start md:static md:z-auto">
      <RingStage
        here={here}
        stops={nodes}
        canAdd={canAdd}
        compact={compact}
        fromId={fromId}
        toId={toId}
        fromStop={fromStop}
        toStop={toStop}
        onSearch={handleSearch}
        onDepartures={handleDepartures}
        onLocateHere={onLocateHere}
        locationError={locationError}
        onExpand={onExpand}
        onSwitchMode={onSwitchMode}
        onGestureStart={closePicker}
        onSearchAction={(sourceId) => {
          if (picker === "search") closePicker();
          else openPicker("search", sourceId);
        }}
        onAddAction={(sourceId) => {
          if (picker === "favorite") closePicker();
          else openPicker("favorite", sourceId);
        }}
        searchExpanded={picker === "search"}
        addExpanded={picker === "favorite"}
        removable
        onRemove={removeNode}
        pickerOpen={picker !== null}
        pickerPanel={pickerPanel}
        footer={footer}
        testId="ring-search"
      />
    </div>
  );
}
