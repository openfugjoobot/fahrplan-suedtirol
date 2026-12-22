"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Stop } from "@/domain/stop";
import { MIN_STOP_QUERY, useStops } from "@/hooks/useStops";
import { InputField } from "@/components/ui/InputField";
import { Icon } from "@/components/ui/Icon";
import { IconButton } from "@/components/ui/IconButton";
import { MAX_FAVORITES, storage } from "@/lib/storage";
import { stripPlacePrefix, withPlacePrefix } from "@/lib/efaPlace";
import { stopIcon } from "@/components/ui/stopIcon";
import { flattenStops, kindLabelKey, splitMatch } from "./stopSuggestions";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/provider";

interface StopComboboxProps {
  label: string;
  /**
   * Formularname des Feldes. Muss eindeutig sein: zwei Felder mit demselben
   * Namen in EINEM Formular bringen Autofill dazu, auf Zugangsdaten zu raten.
   */
  name?: string;
  placeholder: string;
  value: Stop | null;
  onChange: (stop: Stop | null) => void;
  /** Called when the field gains focus; used to lift the mobile sheet. */
  onFocusField?: () => void;
  /** Aktuelle GPS-Position übernehmen; ohne Callback kein GPS-Knopf. */
  onLocate?: () => void;
  locating?: boolean;
  /**
   * Feld wurde geleert (X). Der Aufrufer entscheidet, was mit der Karte
   * passiert — beim Start rueckt sie auf den eigenen Standort.
   */
  onClearField?: () => void;
  /**
   * Randlos (Suchmaske): Die Herkunft zeigt die Schiene, nicht der Pin im Feld.
   */
  bare?: boolean;
  /**
   * Vorschlaege im Fluss statt als schwebende Liste (Schnellwahl).
   *
   * Die Maske braucht das Dropdown ueber der Karte — dort darf nichts
   * nachruecken, sonst wandert das Zielfeld unter dem Finger weg. In der
   * Schnellwahl dagegen waechst die Karte mit: kein Overlay ueber der Karte,
   * und die Tastatur kann keine Treffer verdecken (Vorgabe 22.12.).
   */
  inline?: boolean;
  /**
   * Stern je Treffer anbieten (Favorit an/aus) — für Halte, Adressen,
   * Straßen und POIs. Auch im Suchfeld der Schnellwahl: dort merkt der Stern
   * den Halt vor, ohne ihn gleich als Ziel zu verwenden (Wunsch 21.12.).
   */
  showFavoriteToggle?: boolean;
  /**
   * Stern umgeschaltet (Favorit an/aus). Der Aufrufer zieht dann seine eigene
   * Favoritenliste nach — die Schnellwahl braucht das sofort für den Ring.
   */
  onFavoriteToggle?: (stop: Stop, favorites: Stop[]) => void;
}

/**
 * Haltestellen-, Adress- und Ortssuche mit Vorschlagsliste.
 *
 * Die Liste erscheint NUR nach eigener Eingabe und erst ab
 * `MIN_STOP_QUERY` Zeichen — nicht beim Fokussieren. Vorher zog der Fokus
 * einen leeren Kasten auf (EFA sucht nicht unter drei Zeichen), und in der
 * Suchmaske war das genau die Unruhe, die dort niemand wollte. Unterhalb der
 * Grenze steht eine einzelne ruhige Zeile statt einer Liste.
 *
 * Innerhalb der Liste: eine flache Relevanzliste statt vier Gruppenbloecke,
 * der getippte Teil ist hervorgehoben, der aktive Treffer bleibt beim
 * Pfeilweg sichtbar.
 */
export function StopCombobox({
  label,
  /** Formularname; muss eindeutig sein (zwei Felder im selben Formular). */
  name = "stop-search",
  placeholder,
  value,
  onChange,
  onFocusField,
  onLocate,
  onClearField,
  /** Ortung läuft gerade für dieses Feld — Rückmeldung zeigen statt leer wirken. */
  locating = false,
  bare = false,
  inline = false,
  showFavoriteToggle = true,
  onFavoriteToggle,
}: StopComboboxProps) {
  const t = useT();
  const [query, setQuery] = useState(value?.name ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const hintId = useId();

  const getippt = query.trim().length >= MIN_STOP_QUERY;
  /*
    `value` sperrt die Liste: nach einer Wahl steht der Halt im Feld, und eine
    erneute Suche nach dem vollen Namen brachte nur den Leerzustand
    („Keine Haltestelle gefunden") ueber der eigenen Auswahl.
  */
  const showList = open && !value && getippt;
  const zuKurz = open && !value && query.trim().length > 0 && !getippt;

  const { data: results = [], isFetching, suchbegriff } = useStops(query, showList);
  /*
    Gelten die Treffer schon fuer das, was im Feld steht? Zwischen Tastendruck
    und Anfrage liegen 300 ms Debounce. Ohne diese Pruefung stand in genau
    diesem Fenster „Keine Haltestelle gefunden", bevor ueberhaupt gesucht war.
  */
  const bereit = suchbegriff.trim().toLowerCase() === query.trim().toLowerCase();
  // Favoriten nur zur Anzeige des Stern-Zustands (Stern gefüllt = gespeichert).
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());

  // Feldinhalt folgt der Auswahl — auch wenn sie geleert wird (X = neue Suche).
  // Vorher blieb der alte Text stehen, weil nur ein gesetztes `value` den
  // Suchbegriff überschrieb.
  useEffect(() => {
    setQuery(value?.name ?? "");
  }, [value]);


  useEffect(() => {
    if (!open) return;
    setFavoriteIds(new Set(storage.favorites().map((stop) => stop.id)));
  }, [open]);

  // close on a real outside click — never on a blur timer, which would fire
  // after the next field already has focus and swallow its selection
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setActive(-1);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  /*
    Die aktive Zeile bleibt im Blick. Ohne das lief die Markierung beim
    Pfeilweg unter den Rand der scrollenden Liste, waehrend die Tastatur
    weiterzaehlte (gemessen an der alten 32-Zeilen-Liste).
  */
  useEffect(() => {
    if (active < 0) return;
    document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: "nearest" });
  }, [active, listId]);

  /*
    Eine flache Liste, sortiert nach EFAs `quality` (höher = besser). Vorher
    wurden die Arten reihum gemischt; dann stand eine sehr gute Adresse hinter
    einem mittelmäßigen Halt. Die früheren Gruppenüberschriften kosteten fast
    die halbe Karte.
  */
  const options: Stop[] = useMemo(() => flattenStops(results), [results]);

  const pick = (stop: Stop) => {
    onChange(stop);
    setQuery(stop.name);
    setOpen(false);
    setActive(-1);
  };

  const handleKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      /*
        `preventDefault`: Bei `type="search"` leert Chromium das Feld selbst —
        das feuerte `onChange("")`, und die Liste ging mit den zuletzt
        gesuchten Halten sofort wieder auf. Escape brauchte deshalb zwei
        Anläufe (gemessen 07.12.).
      */
      event.preventDefault();
      setOpen(false);
      setActive(-1);
      return;
    }
    if (!showList || options.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => (i + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => (i <= 0 ? options.length - 1 : i - 1));
    } else if (event.key === "Enter") {
      /*
        Enter ohne Markierung nimmt den ersten Treffer. Vorher passierte
        nichts — das Feld ist kein Absende-Formular, und wer tippt und Enter
        drueckt, meint den naechstliegenden Vorschlag.
      */
      const gewaehlt = options[active >= 0 ? active : 0];
      if (!gewaehlt) return;
      event.preventDefault();
      pick(gewaehlt);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <InputField
        value={query}
        placeholder={locating ? t("search.locating") : placeholder}
        aria-label={label}
        role="combobox"
        aria-expanded={showList}
        aria-controls={showList ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        aria-describedby={zuKurz ? hintId : undefined}
        /*
          Ohne diese Angaben bietet die Android-Tastatur hier Passwoerter an:
          sie kennt das Feld nicht und raet auf Zugangsdaten. Mit Namen,
          abgeschaltetem Autofill und passender Tastatur weiss sie, was es ist.
        */
        /*
          Chrome Android bot hier Passwort-Eingabe an: beide Felder hiessen
          gleich (`stop-search`), waren `type=text` und `autocomplete=off` —
          damit konnte Autofill sie nicht einordnen und riet auf Zugangsdaten.
          Jetzt eigener Name, Suchfeld-Typ und ausdrueckliches "nicht suchen".
        */
        name={name}
        type="search"
        inputMode="search"
        autoComplete="off"
        enterKeyHint="search"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        bare={bare}
        leading={bare ? undefined : <Icon name="map-pin" size={20} className="text-[var(--brand)]" />}
        trailing={
          onLocate ? (
            <IconButton
              icon="locate-fixed"
              size="md"
              iconSize={17}
              label={locating ? t("search.locating") : `${label}: ${t("search.currentPosition")}`}
              title={locating ? t("search.locating") : t("search.currentPosition")}
              aria-busy={locating}
              disabled={locating}
              /*
                Rueckmeldung, solange GPS sucht — sonst wirkt das Feld
                „haengend". Der Frame pulsiert, nicht der Knopf.
              */
              className={locating ? "animate-pulse text-[var(--brand)]" : undefined}
              /*
                Vor dem Abholen der Position die eigene Liste schliessen und den
                Suchbegriff verwerfen. Sonst blieb die Vorschlagsliste mit dem
                alten Begriff („Dein Standort") offen und lief in den
                Leerzustand „Keine Haltestelle gefunden".
              */
              onClick={() => {
                setQuery("");
                setOpen(false);
                setActive(-1);
                onLocate();
              }}
            />
          ) : null
        }
        onClear={() => {
          /*
            X leert das Feld und schließt die Liste; ein Klick ins Feld oeffnet
            sie wieder. Meldet der Aufrufer zusaetzlich `onClear`, weiss er
            davon — der Start rueckt dann auf den eigenen Standort zurueck
            (Wunsch 30.10.).
          */
          setQuery("");
          onChange(null);
          setOpen(false);
          setActive(-1);
          onClearField?.();
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          onChange(null);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => {
          setOpen(true);
          onFocusField?.();
        }}
        onKeyDown={handleKey}
      />

      {zuKurz || showList ? (
        <div
          /*
            z-[1200] gilt nur fuer das schwebende Dropdown: die Suche steht auf
            dem Desktop als Spalte über der Ergebnisliste (Sheet z-30). z-40 war
            ein eigener Stacking-Kontext darunter — die Vorschläge verschwanden
            hinter dem Sheet. Leaflet endet bei 700, also liegt das Feld-Overlay
            sicher darüber.
          */
          className={cn(
            "max-h-[var(--suggest-max)] overflow-auto bg-[var(--surface)]",
            inline
              ? // Im Kartenfluss: Trennlinie statt Karte im Kasten, kein Schatten.
                "relative z-0 mt-1 border-t border-[var(--line)]"
              : cn(
                  "absolute top-full z-[1200] mt-1 rounded-[var(--radius-field)] shadow-[var(--shadow-sheet)]",
                  // Randlos: die Vorschläge folgen der Feldfläche, nicht dem Text.
                  bare ? "-inset-x-2" : "inset-x-0",
                ),
          )}
        >
          {/* Unter drei Zeichen: eine ruhige Zeile statt einer leeren Liste. */}
          {zuKurz ? (
            <p id={hintId} className="px-4 py-3 text-sm text-[var(--ink-muted)]">
              {t("search.minChars", { count: MIN_STOP_QUERY })}
            </p>
          ) : null}

          {showList && options.length === 0 && (!bereit || isFetching) ? (
            <p role="status" className="px-4 py-3 text-sm text-[var(--ink-muted)]">
              {t("search.searching")}
            </p>
          ) : null}

          {showList && bereit && !isFetching && options.length === 0 ? (
            <p role="status" className="px-4 py-3 text-sm text-[var(--ink-muted)]">
              {t("search.noStopFound")}
            </p>
          ) : null}

          {showList && options.length > 0 ? (
            <ul id={listId} role="listbox" aria-label={t("search.suggestions")}>
              {options.map((stop, index) => {
                const teile = splitMatch(stop.name, query);
                const art = t(kindLabelKey(stop));
                const zeile = stop.place ? `${stop.place} · ${art}` : art;
                /*
                  Vorlesetext ausdruecklich setzen: Der sichtbare Name ist fuer
                  das Hervorheben in mehrere Knoten zerlegt, und die
                  Namensberechnung des Browsers klebt die Teile dann ohne
                  Leerzeichen zusammen („Neumarkt,Hauptplatz1"). Mit Ort davor
                  wie am Ring — „Neumarkt, Hauptplatz 1, Adresse".
                */
                const vorlese = `${withPlacePrefix(
                  stop.place,
                  stripPlacePrefix(stop.name, stop.place ?? ""),
                )}, ${art}`;
                return (
                  <li key={stop.id} role="presentation">
                    {/*
                      Zeile = `div` mit zwei gleichrangigen Knoepfen. Der Stern
                      lag vorher als `span role="button"` IM Zeilenknopf —
                      verschachtelte Bedienelemente sind invalides HTML, und
                      Screenreader erreichten den Stern gar nicht (WCAG 4.1.2).
                      Jetzt ist die Zeile selbst der `option`-Knopf, der Stern
                      steht daneben statt darin.
                    */}
                    <div
                      onMouseEnter={() => setActive(index)}
                      className={cn(
                        "flex w-full items-center gap-1 pr-1 text-base text-[var(--ink)]",
                        index === active && "bg-[var(--brand-soft)]",
                      )}
                    >
                      <button
                        type="button"
                        role="option"
                        id={`${listId}-${index}`}
                        aria-selected={index === active}
                        aria-label={vorlese}
                        tabIndex={-1}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => pick(stop)}
                        className="flex min-w-0 flex-1 items-center gap-3 py-2 pl-4 pr-2 text-left text-base text-[var(--ink)]"
                      >
                        <span
                          className={cn(
                            "grid size-6 shrink-0 place-items-center rounded-full",
                            stop.kind === "stop" || !stop.kind
                              ? "bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                              : "bg-[var(--canvas)] text-[var(--ink-muted)]",
                          )}
                        >
                          <Icon name={stopIcon(stop)} size={14} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            title={stop.name}
                            className="block truncate text-base font-medium text-[var(--ink)]"
                          >
                            {teile.map((teil, teilIndex) =>
                              teil.hit ? (
                                /*
                                  Getippter Teil fett UND in der Markenfarbe:
                                  Farbe allein traegt die Information nicht
                                  (WCAG 1.4.1). `bg-transparent` nimmt dem
                                  `mark`-Element den gelben Standardgrund.
                                */
                                <mark
                                  key={teilIndex}
                                  className="bg-transparent font-semibold text-[var(--brand-strong)]"
                                >
                                  {teil.text}
                                </mark>
                              ) : (
                                <span key={teilIndex}>{teil.text}</span>
                              ),
                            )}
                          </span>
                          <span className="block truncate text-xs text-[var(--ink-muted)]">
                            {zeile}
                          </span>
                        </span>
                      </button>
                      {showFavoriteToggle ? (() => {
                        const istFavorit = favoriteIds.has(stop.id);
                        const voll = !istFavorit && favoriteIds.size >= MAX_FAVORITES;
                        const sternName = voll
                          ? t("search.favoriteLimit", { count: MAX_FAVORITES })
                          : istFavorit
                            ? t("search.removeFavorite")
                            : t("search.addFavorite");
                        return (
                          <IconButton
                            icon={istFavorit ? "star-filled" : "star"}
                            /* Mobiles 44-px-Ziel: 32 px lagen im Vorbeiwischen
                               neben der Trefferzeile (gemessen 22.12.). */
                            size="touch"
                            /* Gewaehlt in Markenfarbe, „voll" ausgegraut —
                               den Rahmen setzt der Knopf selbst. */
                            tone={istFavorit ? "strong" : "soft"}
                            label={sternName}
                            disabled={voll}
                            tabIndex={0}
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                              if (voll) return;
                              const next = storage.toggleFavorite(stop);
                              setFavoriteIds(new Set(next.map((entry) => entry.id)));
                              onFavoriteToggle?.(stop, next);
                            }}
                          />
                        );
                      })() : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
