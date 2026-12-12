"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Stop } from "@/domain/stop";
import type { SearchOptions } from "@/domain/searchOptions";
import { StopCombobox } from "./StopCombobox";
import { FavoriteChips } from "./FavoriteChips";
import { Chip } from "./ChipRow";
import { DEFAULT_FILTERS, activeFilterCount, chosenFilters } from "./FilterSheet";
import { useT } from "@/i18n/provider";
import { Icon, type IconName } from "@/components/ui/Icon";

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
  Beschriftung als Katalogschluessel, nicht als deutscher Text: Die Knoepfe
  tragen nur ein Symbol, ihr Name kommt aus `aria-label`/`title`. Fest
  „Zug"/„Seilbahn" hiess: Screenreader hoerten auf `/it/orari` Deutsch.
*/
const MODES = [
  { id: "bus", label: "search.modeBus", icon: "bus" },
  { id: "train", label: "search.modeTrain", icon: "train-front" },
  { id: "cable", label: "search.modeCable", icon: "cable-car" },
] as const satisfies ReadonlyArray<{
  id: "train" | "bus" | "cable";
  label: "search.modeBus" | "search.modeTrain" | "search.modeCable";
  icon: IconName;
}>;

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
  /** Filterfläche öffnen (liegt unter der Suchkarte, nicht darin). */
  onOpenFilters?: () => void;
  /** Wird nach jeder ausgelösten Suche/Abfrage gerufen (Maske zuklappen). */
  /** `withTarget`: Abfrage mit Ziel (Verbindungen) statt nur Start (Abfahrten). */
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
  /** Mobil: der Griff unten klappt die Maske wieder zu. */
  onCollapseRequest?: () => void;
  /** Mobil? Nur dann gibt es den Auf-/Zuklapp-Griff unten. */
  mobile?: boolean;
  /**
   * Eine andere Fläche (z. B. der Filter) liegt darüber: Die Maske tritt weg,
   * statt hinter dem Blatt stehen zu bleiben.
   */
  verdeckt?: boolean;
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
  onOpenFilters,
  onTriggered,
  onTriggeredStill,
  onLocate,
  onFeldWechsel,
  onClearStart,
  locating = null,
  locationError = false,
  onCollapseRequest,
  mobile = false,
  verdeckt = false,
}: SearchSheetProps) {
  const t = useT();
  /*
    Erst nach dem ersten Mount animieren. Beim Start rendert der Server die
    Maske in der Desktop-Form; auf dem Telefon klappt sie mit dem ersten
    Client-Render zu. Mit Transition war das ein sichtbares Auf-und-Zu —
    ohne Transition ist es ein einzelner Frame.
  */
  const [animiert, setAnimiert] = useState(false);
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
    `sta-mbk:filters` — erst danach die Standardwerte. Geladen wird erst nach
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
  const [history, setHistory] = useState<ReturnType<typeof storage.history>>([]);
  const [showAllHistory, setShowAllHistory] = useState(false);

  // Label der Zeit-Pille: live „jetzt", manuell die gewählte Uhrzeit.
  const displayLabel = manualTime ? time : t("search.now");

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
      if (current.to) setHistory(storage.pushHistory(current.from, current.to));
      onSubmit(current, still);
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
  };

  const toggleMode = (id: "train" | "bus" | "cable") => {
    setModes((current) =>
      current.includes(id)
        ? current.length > 1
          ? current.filter((mode) => mode !== id)
          : current
        : [...current, id],
    );
  };

  const filterCount = activeFilterCount({ ...options, modes });

  return (
    <>
      {/*
        Positioniert die Karte selbst — außer der Parent hat sie schon in eine
        Spalte gelegt (Ergebnisliste darunter). Mobil bleibt sie oben im Bild.
      */}
      <div
        className={cn(
          "absolute inset-x-0 top-0 z-40 flex justify-start p-2 md:static md:z-auto md:w-full md:p-0",
          "transition-opacity duration-[var(--motion-fast)] ease-[var(--ease-out)]",
          verdeckt && "pointer-events-none opacity-0",
        )}
        inert={verdeckt || undefined}
      >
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
          className={cn(
            "relative w-full rounded-[var(--radius-sheet)] bg-[var(--surface)] shadow-[var(--shadow-sheet)] max-md:rounded-[var(--radius-sheet)]",
            // Zugeklappt so wenig Fläche wie möglich: 12 px Rand.
            compact ? "p-3" : "p-4",
          )}
        >
          <div
            className={cn(
              "grid items-stretch",
              compact
                ? "grid-cols-[14px_minmax(0,1fr)_32px] gap-x-1.5"
                : "grid-cols-[14px_minmax(0,1fr)_40px] gap-x-2",
            )}
          >
            {/*
              Schiene: Start-Ring und Ziel-Klotz, dazwischen die gestrichelte
              Strecke. Rein dekorativ — die Bedeutung steht im Feldnamen.
              Die Punkte sitzen auf der Mitte der 44-px-Felder; `mt`/`mb`
              rechnen die Beschriftungszeile (h-4) mit ein.
            */}
            <div aria-hidden className="flex flex-col items-center">
              <span
                className={cn(
                  "size-2.5 shrink-0 rounded-full border-2 border-[var(--brand)] bg-[var(--surface)]",
                  compact ? "mt-[17px]" : "mt-[33px]",
                )}
              />
              <span
                className="my-1 w-0.5 flex-1 rounded-full"
                style={{
                  backgroundImage: "repeating-linear-gradient(to bottom, var(--line) 0 3px, transparent 3px 6px)",
                }}
              />
              <span className="mb-[17px] size-2.5 shrink-0 rounded-[3px] bg-[var(--brand)]" />
            </div>

            <div className={cn("flex min-w-0 flex-col", compact ? "gap-1.5" : "gap-2")}>
              <div className="min-w-0">
                <div className="fp-caption" data-open={!compact} data-ready={animiert || undefined}>
                  <div className="min-h-0 overflow-hidden">
                    <span
                      aria-hidden
                      className="block h-4 truncate text-[10.5px] font-bold uppercase leading-4 tracking-[0.09em] text-[var(--ink-muted)]"
                    >
                      {t("search.from")}
                    </span>
                  </div>
                </div>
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
                <div className="fp-caption" data-open={!compact} data-ready={animiert || undefined}>
                  <div className="min-h-0 overflow-hidden">
                    <span
                      aria-hidden
                      className="block h-4 truncate text-[10.5px] font-bold uppercase leading-4 tracking-[0.09em] text-[var(--ink-muted)]"
                    >
                      {t("search.to")}
                    </span>
                  </div>
                </div>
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
              Richtungstausch rechts, zwischen den beiden Feldern: eine eigene
              Spalte, damit er weder die Felder noch die Ortungs-Knöpfe überdeckt.
            */}
            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={swap}
                aria-label={t("search.swap")}
                className={cn(
                  "grid shrink-0 place-items-center rounded-[var(--radius-field)] border border-[var(--line)] text-[var(--ink-muted)] transition-[background-color,border-color,color,transform] duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:bg-[var(--brand-soft)] active:scale-[0.96]",
                  compact ? "size-8" : "size-10",
                )}
              >
                <Icon name="arrow-up-down" size={compact ? 16 : 18} />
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

          <div className={cn("mt-3 flex flex-wrap items-center gap-1.5 pr-1", compact && "hidden")}>
            {MODES.map((mode) => {
              const on = modes.includes(mode.id);
              return (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleMode(mode.id)}
                  aria-label={t(mode.label)}
                  title={t(mode.label)}
                  className={cn(
                    "grid size-11 md:size-9 place-items-center rounded-[var(--radius-pill)] border transition-[background-color,border-color,color,transform] duration-[var(--motion-fast)] ease-[var(--ease-out)] active:scale-[0.96]",
                    on
                      ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                      : "border-[var(--line)] text-[var(--ink-muted)]",
                  )}
                >
                  <Icon name={mode.icon} size={17} />
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowWhen((previous) => !previous)}
              aria-expanded={showWhen}
              className={cn(
                "ml-auto flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] px-3 text-sm transition-[background-color,border-color,color,transform] duration-[var(--motion-fast)] ease-[var(--ease-out)] active:scale-[0.97]",
                timeReady && time
                  ? "bg-[var(--brand-soft)] font-medium text-[var(--brand-strong)]"
                  : "border border-[var(--line)] text-[var(--ink-muted)]",
              )}
            >
              <Icon name="clock" size={16} />
              {/*
                Sichtbare Zeit als Text, der Zweck als `sr-only` darunter: ein
                `aria-label` würde den sichtbaren Text aus dem zugänglichen
                Namen werfen (WCAG 2.5.3, label-content-name-mismatch).
              */}
              <span>{displayLabel}</span>
              <span className="sr-only">{t("search.chooseTime")}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenFilters?.()}
              aria-label={filterCount ? `${t("search.filter")}, ${filterCount}` : t("search.filter")}
              className="relative grid size-11 md:size-9 place-items-center rounded-[var(--radius-pill)] border border-[var(--line)] text-[var(--ink-muted)] transition-[background-color,border-color,color,transform] duration-[var(--motion-fast)] ease-[var(--ease-out)] active:scale-[0.96]"
            >
              <Icon name="filter" size={16} />
              {filterCount ? (
                <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-[var(--brand)] px-1 text-xs font-bold leading-4 text-[var(--on-line)] tabular">
                  {filterCount}
                </span>
              ) : null}
            </button>
          </div>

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
                  className="grid h-11 w-11 md:h-9 md:w-9 shrink-0 place-items-center rounded-[var(--radius-field)] border border-[var(--line)] text-[var(--ink-muted)] hover:bg-[var(--surface)]"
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

          {history.length > 0 && (
            /*
              Zuletzt gesucht wie die Favoriten: zugeklappt eine horizontal
              scrollbare Kette mit vollem Text, der „…"-Button ist das letzte
              Glied; ein Klick klappt alle umbrechend auf.
            */
            <div className="mt-3">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{t("search.recent")}</p>
              {showAllHistory ? (
                <div className="flex flex-wrap items-start gap-1.5">
                  {history.map((entry) => {
                    const caption = `${entry.from.name} → ${entry.to.name}`;
                    return (
                      <div key={`${entry.from.id}-${entry.to.id}`} className="min-w-0 max-w-full">
                        <Chip
                          label={caption}
                          title={caption}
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
                  <ul className="fav-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
                    {history.map((entry) => {
                      const caption = `${entry.from.name} → ${entry.to.name}`;
                      return (
                        <li key={`${entry.from.id}-${entry.to.id}`} className="shrink-0">
                          <Chip
                            label={caption}
                            title={caption}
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
            </div>
          </div>

          {/*
            Mobil: der Griff schaltet die Maske um. Er liegt als kleine Lasche
            UNTER der Karte statt in einer eigenen Zeile — das spart ~36 px
            Höhe im zugeklappten Zustand. Ein echtes Bedienelement mit Name
            und Tastatur; zusätzlich schließt auch ein Tipp auf die Karte.
          */}
          {mobile && (
            <button
              type="button"
              /*
                PointerDown nicht zum Formular durchreichen: das oeffnet die
                Maske sonst zusaetzlich (`onPointerDown` oben). So bleibt
                genau ein Ausloeser — der Klick, der auch per Tastatur kommt.
              */
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => (compact ? onExpandRequest?.() : onCollapseRequest?.())}
              aria-label={compact ? t("search.expand") : t("search.collapse")}
              aria-expanded={!compact}
              className="absolute -bottom-3 left-1/2 grid h-6 w-10 -translate-x-1/2 place-items-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-muted)] shadow-[0_1px_2px_rgba(15,28,34,0.10)] transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand-strong)]"
            >
              <Icon name={compact ? "chevron-down" : "chevron-up"} size={14} />
            </button>
          )}
        </form>
      </div>
    </>
  );
}
