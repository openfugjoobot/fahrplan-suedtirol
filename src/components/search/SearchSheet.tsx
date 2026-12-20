"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import type { Stop } from "@/domain/stop";
import type { SearchOptions } from "@/domain/searchOptions";
import { StopCombobox } from "./StopCombobox";
import { FavoriteChips } from "./FavoriteChips";
import { RouteChip } from "./ChipRow";
import { DEFAULT_FILTERS, activeFilterCount, chosenFilters } from "./filters";
import { FilterControls } from "./FilterControls";
import { ModeButtons } from "./ModeButtons";
import { useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/Icon";

import { storage } from "@/lib/storage";
import { cn } from "@/lib/cn";

export interface SearchFormValue {
  from: Stop | null;
  to: Stop | null;
  via: Stop | null;
  date: string;
  time: string;
  arrival: boolean;
  options: SearchOptions;
}

/*
  Letzter Stand aus dem Speicher: beim erneuten Einhaengen (Wechsel von der
  Schnellwahl) stehen Favoriten und Verlauf sofort da. Ohne diesen Zwischenspeicher
  fehlten sie im ersten Frame und die Karte wuchs erst nach dem Einblenden.
*/
let historyCache: ReturnType<typeof storage.history> | null = null;
let maskMountedBefore = false;

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function nowParts() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
  };
}



interface SearchSheetProps {
  /** Initialwerte; die Fläche hält ihren eigenen Zustand. */
  initial?: Partial<SearchFormValue>;
  onChange: (value: SearchFormValue) => void;
  /**
   * Suche auslösen. `still` hält die Liste klein (Kartenpunkt, Standort) —
   * dort ist die Karte der Hauptteil, die Treffer bleiben ein Streifen.
   */
  onSubmit: (value: SearchFormValue, still?: boolean) => void;
  /** Mobile: Maske zugeklappt (nur Start/Ziel). */
  compact?: boolean;
  /** Mobile: Tipp auf Fläche oder Feld — Maske aufklappen. */
  onExpandRequest?: () => void;
  /**
   * Uhrzeit- oder Filterfeld aufgeklappt (`true`) bzw. wieder zu (`false`).
   * Der Aufrufer blendet dann die anderen Flaechen aus, damit die Maske den
   * Platz hat (Wunsch 17.12.: „macht man Uhrzeit oder Filter an, sollen unten
   * alle sichtbaren Sheets ausgeblendet werden").
   */
  onTrayOpen?: (open: boolean) => void;
  /**
   * Doppelklick auf eine leere Stelle der Maske: zur Schnellwahl wechseln
   * (Wunsch 17.12.).
   */
  onSwitchMode?: () => void;
  /**
   * Wird nach jeder ausgeloesten Suche/Abfrage gerufen (Maske zuklappen).
   * `withTarget`: Abfrage mit Ziel (Verbindungen) statt nur Start (Abfahrten).
   */
  onTriggered?: (withTarget: boolean) => void;
  /** Dasselbe, aber die Liste bleibt klein (Kartenpunkt, Standort). */
  onTriggeredStill?: () => void;
  /** GPS-Position für Start bzw. Ziel übernehmen (Karte/Suchmaske lösen aus). */
  onLocate?: (kind: "start" | "target") => void;
  /**
   * Feld beruehrt (Fokus oder Auswahl). Der Kartenpunkt landet dort, nicht
   * immer bei „Start" (Wunsch 31.10.).
   */
  onFeldWechsel?: (feld: "start" | "target") => void;
  /**
   * Das Startfeld wurde per X geleert. Der Aufrufer holt die Karte dann zum
   * eigenen Standort zurueck (Wunsch 30.10.) — ohne diesen Rueckruf blieb sie
   * auf der alten Haltestelle stehen, obwohl keine mehr gewaehlt war.
   */
  onClearStart?: () => void;
  /** Welches Feld gerade ortet (Rückmeldung im Eingabefeld). */
  locating?: "start" | "target" | null;
  /** Letzte Ortung fehlgeschlagen (Timeout, Berechtigung entzogen). */
  locationError?: boolean;
}

/**
 * Suchkarte oben links. Ein einziger Auslöser: der Button.
 * Start/Ziel müssen gesetzt sein, sonst ist der Button gesperrt.
 */
export function SearchSheet({
  initial,
  onChange,
  onSubmit,
  compact = false,
  onExpandRequest,
  onTrayOpen,
  onSwitchMode,
  onTriggered,
  onTriggeredStill,
  onLocate,
  onFeldWechsel,
  onClearStart,
  locating = null,
  locationError = false,
}: SearchSheetProps) {
  const t = useT();
  /*
    Erst nach dem ersten Mount animieren. Beim Start rendert der Server die
    Maske in der Desktop-Form; auf dem Telefon klappt sie mit dem ersten
    Client-Render zu. Mit Transition war das ein sichtbares Auf-und-Zu —
    ohne Transition ist es ein einzelner Frame.
  */
  const [animiert, setAnimiert] = useState(() => maskMountedBefore);
  // Schon beim ersten Commit merken (vor dem paint), ob die Maske einmal da war;
  // data-ready bleibt bis nach dem ersten Paint aus, damit der erste Aufbau
  // nicht aufklappt. Jedes spaetere Einhaengen startet direkt fertig.
  useIsoLayoutEffect(() => {
    maskMountedBefore = true;
  }, []);
  useEffect(() => setAnimiert(true), []);
  // Kein eigener State mehr: die Felder spiegeln immer den Wert von außen.
  // Dadurch kann die Karte (Popup, Verlauf) sie setzen, ohne dass ein
  // zweiter State dazwischenfunkt.
  const from = initial?.from ?? null;
  const to = initial?.to ?? null;
  // Bewusst leer starten: Server und Client rendern identisch, die Uhrzeit
  // kommt erst nach dem Mounten dazu (sonst Hydration-Mismatch).
  const [date, setDate] = useState(initial?.date ?? "");
  const [time, setTime] = useState(initial?.time ?? "");
  const [timeReady, setTimeReady] = useState(Boolean(initial?.time));
  // Trackt, ob der Nutzer Datum/Zeit manuell geändert hat → dann live-Update stoppen.
  // Ein Deep-Link bringt feste Werte mit, die gelten wie eine manuelle Wahl.
  const [manualDate, setManualDate] = useState(Boolean(initial?.date));
  const [manualTime, setManualTime] = useState(Boolean(initial?.time));

  useEffect(() => {
    if (initial?.time) return;
    const now = nowParts();
    setDate((current) => current || now.date);
    setTime((current) => current || now.time);
    setTimeReady(true);
  }, [initial?.time]);

  /*
    Ein geteilter Link bringt Datum/Zeit mit. Sie sind eine feste Wahl, keine
    Live-Uhr — deshalb übernehmen und als manuell markieren. Im Live-Betrieb
    ist `initial.date` leer, der Effekt tut dann nichts.
  */
  useEffect(() => {
    if (!initial?.date) return;
    setDate(initial.date);
    setManualDate(true);
  }, [initial?.date]);
  useEffect(() => {
    if (!initial?.time) return;
    setTime(initial.time);
    setManualTime(true);
  }, [initial?.time]);

  // Live-Update der Uhrzeit/Datum im Label solange nicht manuell gesetzt
  // KEIN Auto-Submit mehr – nur Label aktualisieren
  useEffect(() => {
    if (manualTime) return;
    const timer = window.setInterval(() => {
      const now = nowParts();
      if (!manualDate) setDate(now.date);
      setTime(now.time);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [manualDate, manualTime]);
  const [arrival, setArrival] = useState(initial?.arrival ?? false);
  /*
    Filter: kontrolliert (die Flaeche liegt ausserhalb und schreibt nach oben).
    Hat das Formular noch keine, gelten die GESPEICHERTEN Werte aus
    `fahrplan:filters` — erst danach die Standardwerte. Geladen wird erst nach
    dem Mounten, sonst kollidiert die Anzeige mit dem Server-Rendern.
  */
  const [storedFilters, setStoredFilters] = useState<SearchOptions | null>(null);
  /*
    Achtung: das Formular traegt oft ein LEERES Objekt (`{}`) — das ist nicht
    `null` und haette die gespeicherten Filter verdeckt. Nur eine gefuellte
    Auswahl gilt als eigene.
  */
  /*
    Standardwerte < gespeicherte Werte < echte Auswahl aus dem Formular.
    Das Formular traegt beim ersten Rendern die Standards (sie werden
    weitergereicht) — nur echte Abweichungen ueberschreiben die gespeicherten
    Filter (siehe `chosenFilters`).
  */
  /*
    WICHTIG: memoisiert. Ein frisches Objekt bei jedem Render liess den
    Ausloese-Effekt unten bei JEDEM Render laufen — jede Ausloesung klappt
    Maske und Sheets zu, die App war kaum bedienbar.
  */
  const options: SearchOptions = useMemo(
    () => ({ ...DEFAULT_FILTERS, ...(storedFilters ?? {}), ...chosenFilters(initial?.options) }),
    [storedFilters, initial?.options],
  );
  // Verkehrsmittel: Standard alle an, gespeicherte Auswahl uebernimmt nach dem Mounten.
  const [modes, setModes] = useState<Array<"train" | "bus" | "cable">>(["train", "bus", "cable"]);
  const [modesReady, setModesReady] = useState(false);
  // Nach dem Mounten geöffnet, damit Datum/Zeit sichtbar sind (Client-only Inhalt).
  const [showWhen, setShowWhen] = useState(false);
  /** Filter liegen in der Maske und klappen unter den Verkehrsmitteln auf. */
  const [showFilters, setShowFilters] = useState(false);
  const [history, setHistory] = useState<ReturnType<typeof storage.history>>(
    () =>
      maskMountedBefore && typeof window !== "undefined"
        ? storage.history()
        : (historyCache ?? []),
  );
  const [showAllHistory, setShowAllHistory] = useState(false);
  useEffect(() => {
    historyCache = history;
  }, [history]);

  // Label der Zeit-Pille: live „jetzt", manuell die gewählte Uhrzeit.
  const displayLabel = manualTime ? time : t("search.now");

  /*
    Uhrzeit oder Filter offen: die Maske wird hoch, die Sheets unten muessen
    weg (Wunsch 17.12.). Der Aufrufer entscheidet, was er damit macht; hier
    wird nur gemeldet und beim Verlassen der Maske wieder zurueckgesetzt.
  */
  const trayOpen = showWhen || showFilters;
  const trayRef = useRef(onTrayOpen);
  trayRef.current = onTrayOpen;
  useEffect(() => {
    trayRef.current?.(trayOpen);
  }, [trayOpen]);
  useEffect(() => () => trayRef.current?.(false), []);
  /*
    Zugeklappt (auf dem Telefon: schmale Maske) gibt es keine Felder mehr —
    Uhrzeit/Filter duerfen den Sheet-Platz nicht weiter blockieren.
  */
  useEffect(() => {
    if (!compact) return;
    setShowWhen(false);
    setShowFilters(false);
  }, [compact]);

  /*
    Doppelklick auf eine leere Stelle der Maske wechselt zur Schnellwahl
    (Wunsch 17.12.). Bedienelemente sind ausgenommen — dort waere der zweite
    Klick ein zweiter Befehl — und die Auswahl des Textes wird verworfen, sonst
    bleibt ein blau markiertes Wort stehen.
  */
  const wechsleBeiDoppelklick = (event: ReactMouseEvent<HTMLElement>) => {
    const ziel = event.target as HTMLElement | null;
    if (ziel?.closest("button, a, input, label, select, textarea, [role='option'], [role='listbox']")) {
      return;
    }
    event.preventDefault();
    window.getSelection()?.removeAllRanges();
    onSwitchMode?.();
  };

  // Erst nach dem Mounten lesen — localStorage gibt es beim Server-Rendern nicht.
  useEffect(() => {
    setHistory(storage.history());
    /*
      Gespeicherte Filter und Verkehrsmittel uebernehmen. `hatEigene` schuetzt
      eine laufende Auswahl (z. B. Deep-Link oder gerade angewendete Filter).
    */
    setStoredFilters(storage.filters());
    const gespeicherteModi = storage.modes();
    if (gespeicherteModi && gespeicherteModi.length > 0) setModes(gespeicherteModi);
    setModesReady(true);
     
  }, []);

  // Auswahl der Verkehrsmittel merken (erst nach dem Laden, sonst ueberschreibt
  // der erste Lauf die gespeicherte Auswahl mit dem Standard).
  useEffect(() => {
    if (!modesReady) return;
    storage.setModes(modes);
  }, [modes, modesReady]);

  /**
   * Wert für Abfragen: solange Datum/Zeit nicht manuell gesetzt sind, wird
   * IMMER die aktuelle Uhrzeit gesendet („ab jetzt"), auch wenn das Label
   * minutenlang offen stand. Manuell gesetzte Werte bleiben stehen.
   */
  const value: SearchFormValue = {
    from,
    to,
    via: null,
    // Live leer lassen: der Abfrageteil setzt dann „jetzt" beim Senden ein.
    // Ein konkreter Wert hier würde bei jedem Tick den Query-Schlüssel ändern
    // und die Listen neu laden — genau der Fehler („aktualisiert jede Minute").
    date: manualDate ? date : "",
    time: manualTime ? time : "",
    arrival,
    options: { ...options, modes },
  };

  // Signatur nur der MANUELL gesetzten Zeit (leer = live).
  const manualWhen = `${manualDate ? date : ""}|${manualTime ? time : ""}`;

  /*
    Filter aendern: im Speicher merken (`fahrplan:filters`), in der Maske
    anzeigen und dem Formular mitgeben — der Ausloese-Effekt sucht dann neu.
  */
  const applyFilters = (next: SearchOptions) => {
    const withModes = { ...next, modes };
    setStoredFilters(next);
    storage.setFilters(withModes);
    onChange({ ...value, options: withModes });
  };

  const setFrom = (next: Stop | null) => onChange({ ...value, from: next });
  const setTo = (next: Stop | null) => onChange({ ...value, to: next });

  /*
    Die automatische Suche darf NUR nach einer echten Auswahl laufen, nicht
    nach dem Tippen: das Kombinationsfeld meldet beim Tippen `null`, und der
    Effekt unten haette dann eine Suche ausgeloest — die nimmt mobil den
    Fokus vom Feld und schliesst damit die Tastatur. Beim Start faellt das
    nicht auf, weil dort meist noch kein Ziel gesetzt ist.
  */
  const auswahlRef = useRef(false);
  /*
    Zuletzt gesuchte Haltestellen fuer das leere Vorschlagsfeld. Steht hier im
    Zustand, weil jede Auswahl (Tipp in der Liste, Favorit, Verlauf, Karte) sie
    fortschreibt — und das Feld beim naechsten Oeffnen den neuen Stand braucht.
  */
  const [recentStops, setRecentStops] = useState<Stop[]>([]);
  /* Zaehler: erst wenn er steigt, sehen die Felder den neuen Stand. */
  const [stopsTick, setStopsTick] = useState(0);
  useEffect(() => setRecentStops(storage.recentStops()), []);

  const waehle =
    (setter: (next: Stop | null) => void) =>
    (next: Stop | null) => {
      auswahlRef.current = Boolean(next);
      /* Jede gewaehlte Haltestelle ist eine „zuletzt gesuchte". */
      if (next) {
        setRecentStops(storage.pushRecentStop(next));
        setStopsTick((n) => n + 1);
      }
      /* Zaehler hochziehen: loest den Such-Effekt auch dann aus, wenn nur das
         Ziel gewaehlt wurde und sich sonst nichts aendert. */
      if (next) setAuswahlZaehler((n) => n + 1);
      setter(next);
    };

  /*
    Formular nach außen spiegeln — aber nur bei ECHTEN Änderungen. Der
    Live-Tick der Uhrzeit ändert zwar `date`/`time`, im Live-Betrieb geht
    nach außen aber ein leerer Wert. Ein Vergleich der Signatur verhindert,
    dass der Tick `changeForm` ruft: sonst würde er die Auswahl verwerfen und
    die Abfragen neu auslösen.
  */
  const lastSent = useRef("");
  useEffect(() => {
    const signature = JSON.stringify([
      from?.id ?? null,
      to?.id ?? null,
      value.date,
      value.time,
      arrival,
      options,
      modes,
    ]);
    if (signature === lastSent.current) return;
    lastSent.current = signature;
    onChange(value);
     
  });


  /**
 * Wartezeit vor der automatischen Suche. 450 ms waren zu knapp: wer eine
 * Haltestelle aus der Vorschlagsliste waehlte und gleich danach das Ziel
 * tippte, loeste schon einen Lauf aus und die Liste flackerte zweimal.
 * Lieber eine Zehntelsekunde laenger warten und dafuer ruhig suchen.
 */
const TRIGGER_DELAY_MS = 650;

/**
   * Automatisch suchen: Start/Ziel/Filter/Verkehrsmittel lösen nach kurzer
   * Pause einen Durchlauf aus. Datum und Uhrzeit tun das NICHT — die laufen
   * live mit, ohne die Ergebnisse neu zu holen (Ivan: „nicht die gesamte
   * Seite neu laden").
   */
  const trigger = useCallback(
    (
      current: SearchFormValue,
      /*
        `still`: Liste bleibt klein (peek). Kartenpunkt und Standort setzen das,
        weil dort die Karte der Hauptteil ist — die Suche laeuft trotzdem.
      */
      still = false,
    ) => {
      if (!current.from) return;
      /*
        Vor jeder Suche Uhrzeit- und Filterfeld schliessen: solange sie offen
        sind, blendet die App die Ergebnis-Sheets unten aus — sie kaemen sonst
        gar nicht zum Vorschein.
      */
      setShowWhen(false);
      setShowFilters(false);
      onSubmit(current, still);
      // `runSearch` schreibt den Verlauf; hier nur die eigene Liste nachziehen.
      if (current.to) setHistory(storage.history());
      if (!still) onTriggered?.(Boolean(current.to));
      else onTriggeredStill?.();
    },
    [onSubmit, onTriggered, onTriggeredStill],
  );

  /*
    Wann automatisch gesucht wird:
      - Haltestelle aus dem Dropdown gewaehlt (auswahlRef)
      - Filter, Verkehrsmittel oder eine manuelle Zeit geaendert
    NICHT beim Tippen: das Kombinationsfeld meldet dann `null`, die Suche
    naehme den Fokus vom Feld und schloesse mobil die Tastatur.
  */
  const nebenSignatur = useMemo(
    () => JSON.stringify([arrival, options, modes, manualWhen]),
    [arrival, options, modes, manualWhen],
  );
  /*
    Drei Ausloeser in EINER Signatur:
      1. Haltestelle aus dem Dropdown (Zaehler, nicht der Objektwert — sonst
         liefe der Effekt bei jedem Render neu)
      2. Filter, Verkehrsmittel, manuelle Zeit
      3. ob ein Start gesetzt ist
    Vorher standen nur 2 und 3 in den Abhaengigkeiten: waehlte man das ZIEL
    aus dem Dropdown, aenderte sich keiner von beiden und der Effekt lief
    gar nicht — die Suche blieb aus.
  */
  const [auswahlZaehler, setAuswahlZaehler] = useState(0);
  const signatur = `${nebenSignatur}|${from != null}|${auswahlZaehler}`;
  const letzteSignatur = useRef<string | null>(null);

  /*
    Aenderungen von AUSSEN nicht doppelt suchen lassen.
    Kartenpunkt und Standort setzen `form` selbst und suchen direkt — die
    Sheet sieht danach den neuen Wert und feuerte denselben Lauf noch einmal,
    diesmal mit voller Liste (`full`). Deshalb vergleicht der Effekt auch
    die von aussen kommenden Werte und steigt aus, wenn sie sich bewegt
    haben, ohne dass hier jemand getippt hat.
  */
  const aussenSignatur = `${from?.id ?? ""}|${to?.id ?? ""}`;
  const letzteAussen = useRef<string | null>(null);

  useEffect(() => {
    if (!from) return;
    const vonAussenGeaendert =
      letzteAussen.current !== null && letzteAussen.current !== aussenSignatur;
    letzteAussen.current = aussenSignatur;
    const geaendert = letzteSignatur.current !== null && letzteSignatur.current !== signatur;
    letzteSignatur.current = signatur;
    const ausDropdown = auswahlRef.current;
    auswahlRef.current = false;
    /* Von aussen gesetzt und hier nichts getippt: die Suche lief schon. */
    if (vonAussenGeaendert && !ausDropdown) return;
    if (!ausDropdown && !geaendert) return;
    const timer = window.setTimeout(
      () =>
        trigger({
          ...value,
          date: manualDate ? date : nowParts().date,
          time: manualTime ? time : nowParts().time,
        }),
      TRIGGER_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
    /*
      Der Live-Tick der Uhr schreibt zwar in `date`/`time`, `manualWhen` bleibt
      dabei aber konstant („") — sonst laedt die Liste minuetlich neu.
      Absicht: die Signatur steuert den Lauf, nicht jedes Feld einzeln — sonst
      waere der Effekt bei jeder Uhr-Aenderung wieder dran.
    */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signatur]);

  const swap = () => {
    /*
      Beide Felder in einem Schritt: zwei onChange-Aufrufe würden sich
      gegenseitig überschreiben (jeder kennt nur den alten Wert des anderen).
      Der Zaehler ist hier PFLICHT: getauscht bleiben Start und Ziel beide
      gesetzt, `from != null` und die Nebensignatur aendern sich also nicht —
      ohne den Zaehler liefe der Such-Effekt gar nicht.
    */
    if (from && to) {
      auswahlRef.current = true;
      setAuswahlZaehler((n) => n + 1);
    }
    onChange({ ...value, from: to, to: from });
  };

  /** Verlaufseintrag übernehmen und sofort suchen (gleiche Regel wie „suchen"). */
  const pickHistory = (entry: { from: Stop; to: Stop }) => {
    /*
      Beide Felder in EINEM onChange setzen. Zwei Aufrufe hintereinander bauen
      jeweils aus demselben alten `value` — der zweite überschreibt den ersten,
      und der Start fiel weg (derselbe Fehler wie beim Tausch-Knopf).
    */
    /* Direktes Suchen: `auswahlRef` bleibt false, sonst feuert der Effekt
       gleich noch einmal. */
    auswahlRef.current = false;
    setShowWhen(false);
    setShowFilters(false);
    onChange({ ...value, from: entry.from, to: entry.to });
    onSubmit({
      from: entry.from,
      to: entry.to,
      via: null,
      date,
      time,
      arrival,
      options: { ...options, modes },
    });
    setHistory(storage.history());
  };

  const filterCount = activeFilterCount({ ...options, modes });

  return (
    <>
      {/*
        Positioniert die Karte selbst — außer der Parent hat sie schon in eine
        Spalte gelegt (Ergebnisliste darunter). Mobil bleibt sie oben im Bild.
      */}
      <div className="relative z-40 flex w-full justify-start md:static md:z-auto">
        <form
          aria-label={t("search.title")}
          /* Sprachunabhaengig: die Karte und die App suchen das Formular
             ueber dieses Merkmal — der aria-label ist uebersetzt. */
          data-search-form=""
          /*
            Autofill im ganzen Formular aus: die Felder sind eine Ortssuche und
            keine Zugangsdaten. Sonst bietet die Android-Tastatur Passwoerter an.
          */
          autoComplete="off"
          onSubmit={(event) => {
            // Kein Suchbutton mehr: Enter löst sofort aus.
            event.preventDefault();
            if (from) trigger(value);
          }}
          // Tipp auf die weiße Fläche (auch zwischen den Feldern) öffnet die Maske.
          onPointerDown={(event) => {
            if (!compact) return;
            /*
              Ein Tipp auf ein Bedienelement gehört dem Element: Ortung, Tausch
              und X wirken auch bei zugeklappter Maske, ohne sie vorher
              aufzuklappen (sonst brauchte es zwei Tipps). Vorschlagsliste
              ebenso — dort verschiebt das Aufklappen die Liste unter dem Finger.
            */
            if ((event.target as HTMLElement).closest("button, [role='listbox']")) return;
            onExpandRequest?.();
          }}
          onDoubleClick={compact ? undefined : wechsleBeiDoppelklick}
          className={cn(
            "relative w-full",
            /*
              Zugeklappt nur noch schmale Polster oben/unten — die Felder
              bringen ihre eigene Hoehe mit, die weissen Raender kosteten nur
              Platz. Aufgeklappt bleibt das grosszuegige p-3, damit der
              Zusatzinhalt (Favoriten, Verlauf) nicht an den Kanten klebt.
            */
            /*
              Keine feste Mindesthoehe mehr: das Panel waechst nur mit seinem
              Inhalt. Die frueheren 23 rem liessen unter den Knoepfen einen
              grossen leeren Bereich stehen, wenn wenige Favoriten/Verlauf
              Eintraege da waren.
            */
            compact ? "px-3 py-1.5" : "p-3",
          )}
        >
          <div className="grid grid-cols-[14px_minmax(0,1fr)_36px] items-stretch gap-x-1.5">
            {/*
              Schiene: Start-Ring und Ziel-Klotz, dazwischen die gestrichelte
              Strecke. Rein dekorativ — die Bedeutung steht im aria-label der
              Felder. Die Punkte sitzen auf der Mitte der 44-px-Felder.
            */}
            <div aria-hidden className="flex flex-col items-center">
              <span className="mt-[17px] size-2.5 shrink-0 rounded-full border-2 border-[var(--brand)] bg-[var(--surface)]" />
              <span
                className="my-1 w-0.5 flex-1 rounded-full"
                style={{
                  backgroundImage: "repeating-linear-gradient(to bottom, var(--line) 0 3px, transparent 3px 6px)",
                }}
              />
              <span className="mb-[17px] size-2.5 shrink-0 rounded-full bg-[var(--brand)]" />
            </div>

            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="min-w-0">
                <StopCombobox
                  label={t("search.from")}
                  name="from-stop"
                  placeholder={t("search.fromPlaceholder")}
                  value={from}
                  bare
                  onChange={(stop) => {
                    onFeldWechsel?.("start");
                    waehle(setFrom)(stop);
                  }}
                  onFocusField={() => onFeldWechsel?.("start")}
                  onLocate={onLocate ? () => onLocate("start") : undefined}
                  onClearField={onClearStart}
                  /* Leeres Feld: die zuletzt gesuchten Haltestellen. */
                  recentStops={recentStops}
                  key={`from-${stopsTick}`}
                  locating={locating === "start"}
                />
              </div>

              <div className="min-w-0">
                <StopCombobox
                  label={t("search.to")}
                  name="to-stop"
                  placeholder={t("search.toPlaceholder")}
                  value={to}
                  bare
                  onChange={(stop) => {
                    onFeldWechsel?.("target");
                    waehle(setTo)(stop);
                  }}
                  onFocusField={() => onFeldWechsel?.("target")}
                  onLocate={onLocate ? () => onLocate("target") : undefined}
                  /* Leeres Feld: die zuletzt gesuchten Haltestellen. */
                  recentStops={recentStops}
                  key={`to-${stopsTick}`}
                  locating={locating === "target"}
                />
              </div>
            </div>

            {/*
              Richtungstausch rechts, mittig zwischen Start- und Zielfeld: eine
              eigene Spalte, damit er weder die Felder noch die Ortungs-Knoepfe
              ueberdeckt (Wunsch 16.12.).
            */}
            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={swap}
                aria-label={t("search.swap")}
                className="grid size-8 shrink-0 place-items-center rounded-[var(--radius-field)] border border-[var(--line)] text-[var(--ink-muted)] transition-[background-color,border-color,color,transform] duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:bg-[var(--brand-soft)] active:scale-[0.96]"
              >
                <Icon name="arrow-up-down" size={16} />
              </button>
            </div>
          </div>

          {locationError && (
            /*
              Die Ortung ist stumm gescheitert (Timeout, Berechtigung
              entzogen) — vorher passierte sichtbar nichts. `role="status"`
              meldet es auch Screenreadern.
            */
            <p role="status" aria-live="polite" className="mt-2 text-sm text-[var(--cancel)]">
              {t("search.locationFailed")}
            </p>
          )}

          {/*
            Auf-/Zuklappen als Akkordeon: `grid-template-rows` 0fr -> 1fr.
            Zugeklappt bleibt der Inhalt im Baum (beim Öffnen springt nichts),
            ist aber `inert`: nicht fokussierbar, nicht vorgelesen.
          */}
          <div className="fp-mask-extra" data-open={!compact} data-ready={animiert || undefined} inert={compact || undefined}>
            <div className="min-h-0 overflow-hidden">
            {/* Favoriten bleiben auch bei offenem Filter stehen: es ist Platz
                (die Sheets sind ausgeblendet), und der Weg zu einem Halt ist
                der schnellste Filter (Wunsch 17.12.). */}
            <FavoriteChips
              onPick={(stop) => {
                /*
                  Ueber `waehle`, nicht direkt: nur der Wrapper zieht den
                  Zaehler hoch, und nur der loest die Suche aus. Mit `setTo`
                  landete die Haltestelle im Feld, gesucht wurde aber nicht.
                */
                /*
                  `auswahlRef` setzen: dieser Weg ist kein Tippen im Feld,
                  sondern die Wahl einer Haltestelle — der Effekt soll wie bei
                  der Trefferliste suchen und das Blatt oeffnen (`onTriggered`).
                  Ohne das Flag galt es als „von aussen gesetzt" und stieg aus:
                  die Karte zoomte, das Abfahrten-Blatt blieb unsichtbar
                  (gemeldet 30.10.).
                */
                auswahlRef.current = true;
                if (!from) waehle(setFrom)(stop);
                else waehle(setTo)(stop);
              }}
            />

          {history.length > 0 && (
            /*
              Zuletzt gesucht steht VOR der Filterleiste (Wunsch 17.12.) und
              bleibt auch bei geoeffnetem Filter sichtbar (Wunsch 18.12.).
            */
            <div className="mt-3">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{t("search.recent")}</p>
              {showAllHistory ? (
                /*
                  Auch die aufgeklappte Verlaufsliste bleibt hoehenbegrenzt
                  und scrollt intern — sonst schob eine lange Liste die
                  Suchmaske ueber den Bildschirmrand hinaus (gemeldet 20.12.).
                */
                <div
                  data-testid="history-all"
                  className="-mr-1 flex max-h-[9.5rem] flex-wrap items-start gap-1.5 overflow-y-auto overscroll-contain pr-1"
                >
                  {history.map((entry) => {
                    const caption = `${entry.from.name} → ${entry.to.name}`;
                    return (
                      <div key={`${entry.from.id}-${entry.to.id}`} className="min-w-0 max-w-full">
                        <RouteChip
                          from={entry.from.name}
                          to={entry.to.name}
                          onPick={() => pickHistory(entry)}
                          removeLabel={`${caption} entfernen`}
                          onRemove={() => setHistory(storage.removeHistory(entry.from.id, entry.to.id))}
                        />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <ul className="fav-scroll flex min-w-0 flex-1 snap-x items-center gap-1.5 overflow-x-auto pb-0.5 pr-1">
                    {history.map((entry) => {
                      const caption = `${entry.from.name} → ${entry.to.name}`;
                      return (
                        <li
                          key={`${entry.from.id}-${entry.to.id}`}
                          className="min-w-0 max-w-[85%] shrink-0 snap-start"
                        >
                          <RouteChip
                            from={entry.from.name}
                            to={entry.to.name}
                            onPick={() => pickHistory(entry)}
                            removeLabel={`${caption} entfernen`}
                            onRemove={() => setHistory(storage.removeHistory(entry.from.id, entry.to.id))}
                          />
                        </li>
                      );
                    })}
                    {history.length > 3 && (
                      <li className="shrink-0">
                        <button
                          type="button"
                          aria-label={t("search.historyShowAll", { count: history.length })}
                          aria-expanded={false}
                          onClick={() => setShowAllHistory(true)}
                          className="inline-flex h-11 md:h-[30px] items-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--canvas)] px-2.5 text-xs leading-none text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
                        >
                          …
                        </button>
                      </li>
                    )}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className={cn("mt-3 flex flex-nowrap items-center gap-1", compact && "hidden")}>
            <ModeButtons modes={modes} onChange={(next) => setModes(next)} />
            <button
              type="button"
              onClick={() =>
                setShowWhen((previous) => {
                  const next = !previous;
                  // Immer nur eine Einstellung offen: Filter inline schliessen.
                  if (next) setShowFilters(false);
                  return next;
                })
              }
              aria-expanded={showWhen}
              className={cn(
                "ml-auto flex h-11 min-w-0 shrink items-center gap-1 rounded-[var(--radius-pill)] px-1.5 text-sm transition-[background-color,border-color,color,transform] duration-[var(--motion-fast)] ease-[var(--ease-out)] active:scale-[0.97] md:h-9",
                timeReady && time
                  ? "bg-[var(--brand-soft)] font-medium text-[var(--brand-strong)]"
                  : "border border-[var(--line)] text-[var(--ink-muted)]",
              )}
            >
              <Icon name="clock" size={16} className="shrink-0" />
              {/*
                Sichtbare Zeit als Text, der Zweck als `sr-only` darunter: ein
                `aria-label` würde den sichtbaren Text aus dem zugänglichen
                Namen werfen (WCAG 2.5.3, label-content-name-mismatch).
              */}
              <span className="truncate">{displayLabel}</span>
              <span className="sr-only">{t("search.chooseTime")}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !showFilters;
                setShowFilters(next);
                if (next) {
                  // Nur eine Einstellung zur Zeit: die Uhrzeit klappt zu.
                  setShowWhen(false);
                }
              }}
              aria-expanded={showFilters}
              aria-label={filterCount ? `${t("search.filter")}, ${filterCount}` : t("search.filter")}
              className="relative grid size-11 shrink-0 md:size-9 place-items-center rounded-[var(--radius-pill)] border border-[var(--line)] text-[var(--ink-muted)] transition-[background-color,border-color,color,transform] duration-[var(--motion-fast)] ease-[var(--ease-out)] active:scale-[0.96]"
            >
              <Icon name="filter" size={16} />
              {filterCount ? (
                <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-[var(--brand)] px-1 text-xs font-bold leading-4 text-[var(--on-line)] tabular">
                  {filterCount}
                </span>
              ) : null}
            </button>
          </div>

          {showFilters && (
            /*
              Der Filterblock scrollt immer in sich: auf kleinen Bildschirmen
              waeren die unteren Optionen sonst nicht erreichbar (Wunsch
              18.12.), am Desktop schob er die Ergebnisliste unter sich weg
              (gemessen 17.12.: nur eine Zeile sichtbar).
            */
            <div
              /*
                Immer IM Maskenblock, auch am Desktop (Wunsch 17.12.): die
                Maske waechst mit, sehr lange Inhalte scrollen im Block.
              */
              className="mt-2 max-h-[25vh] overflow-y-auto overscroll-contain rounded-[var(--radius-field)] bg-[var(--canvas)] p-2.5 md:max-h-[240px]"
            >
              <FilterControls value={options} onChange={applyFilters} />
            </div>
          )}

          {showWhen && (
            <div className="mt-2 flex flex-col gap-2 rounded-[var(--radius-field)] bg-[var(--canvas)] p-2">
              {/* Zeile 1: Datum · Uhrzeit · Reset auf jetzt */}
              <div className="flex gap-2">
                <input
                  type="date"
                  name="departure-date"
                  autoComplete="off"
                  aria-label={t("search.date")}
                  value={date}
                  onChange={(event) => {
                    setDate(event.target.value);
                    setManualDate(true);
                  }}
                  className="h-9 min-w-0 flex-1 rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] px-2 text-sm text-[var(--ink)]"
                />
                <input
                  type="time"
                  name="departure-time"
                  autoComplete="off"
                  aria-label={arrival ? t("search.arrivalTime") : t("search.departureTime")}
                  value={time}
                  onChange={(event) => {
                    setTime(event.target.value);
                    setManualTime(true);
                  }}
                  className="h-9 w-24 shrink-0 rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] px-2 text-sm text-[var(--ink)]"
                />
                {/*
                  Reset auf jetzt. Reiner Icon-Knopf, sitzt in derselben Zeile
                  wie Datum und Uhrzeit. Bewusst IMMER vorhanden und gleich
                  gestylt — verschwinden ließ die Zeile springen.
                */}
                <button
                  type="button"
                  onClick={() => {
                    const now = nowParts();
                    setDate(now.date);
                    setTime(now.time);
                    setManualDate(false);
                    setManualTime(false);
                  }}
                  aria-label={t("search.resetNow")}
                  title={t("search.resetNow")}
                  /* Gleiche Hoehe wie Datum und Uhrzeit daneben (36 px). */
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-[var(--radius-field)] border border-[var(--line)] text-[var(--ink-muted)] hover:bg-[var(--surface)]"
                >
                  <Icon name="rotate-ccw" size={15} />
                </button>
              </div>
              {/* Zeile 2: Abfahrt / Ankunft */}
              <div className="flex gap-1" role="group" aria-label={t("search.depArrAria")}>
                <button
                  type="button"
                  onClick={() => setArrival(false)}
                  aria-pressed={!arrival}
                  className={
                    !arrival
                      ? "h-9 flex-1 rounded-[var(--radius-pill)] border border-[var(--brand)] bg-[var(--brand-soft)] px-2 text-sm font-semibold text-[var(--brand-strong)]"
                      : "h-9 flex-1 rounded-[var(--radius-pill)] border border-[var(--line)] px-2 text-sm text-[var(--ink-muted)]"
                  }
                >{t("search.departure")}</button>
                <button
                  type="button"
                  onClick={() => setArrival(true)}
                  aria-pressed={arrival}
                  className={
                    arrival
                      ? "h-9 flex-1 rounded-[var(--radius-pill)] border border-[var(--brand)] bg-[var(--brand-soft)] px-2 text-sm font-semibold text-[var(--brand-strong)]"
                      : "h-9 flex-1 rounded-[var(--radius-pill)] border border-[var(--line)] px-2 text-sm text-[var(--ink-muted)]"
                  }
                >{t("search.arrival")}</button>
              </div>
            </div>
          )}

            </div>
          </div>

          {/*
            Kein eigener Griff mehr unter der Maske (Wunsch 16.12.): die
            schwebende Chevron-Pille stand fast auf dem Sheet-Griff und machte
            den Uebergang unruhig. Aufklappen geht ueber den Tipp auf das
            Formular (onPointerDown oben), Zuklappen ueber den Tipp auf die
            Karte (TimetableApp). Unten bleibt nur noch der Sheet-Griff.
          */}
        </form>
      </div>
    </>
  );
}
