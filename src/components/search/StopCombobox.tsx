"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Stop } from "@/domain/stop";
import { useStops } from "@/hooks/useStops";
import { InputField } from "@/components/ui/InputField";
import { Icon } from "@/components/ui/Icon";
import { storage } from "@/lib/storage";
import { motIcon, motKind } from "@/components/ui/mot";
import { groupStops, type StopGroup } from "./groupStops";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/provider";

/** Icon je Trefferart: Haltestelle zeigt das Verkehrsmittel, Adressen Pin, Straßen Route, POIs Stern. */
const STOP_KIND_ICON: Record<NonNullable<Stop["kind"]>, Parameters<typeof Icon>[0]["name"]> = {
  stop: "map-pin",
  location: "locate-fixed",
  address: "map-pin",
  street: "route",
  poi: "star",
};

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
   * Zuletzt gesuchte Haltestellen, neueste zuerst. Ohne Wert zeigt das leere
   * Feld nichts (Tests, Aufrufer ohne Verlauf).
   */
  recentStops?: Stop[];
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
   * Stern je Treffer anbieten (Favorit an/aus). Im „+"-Dropdown der
   * Schnellwahl nicht: dort legt bereits die Auswahl den Favoriten an.
   */
  showFavoriteToggle?: boolean;
  /**
   * Nur Haltestellen anbieten — keine Adressen, Strassen oder Hausnummern.
   * Fuer die Schnellwahl: dort landen nur Halte als Favoriten (Wunsch 17.12.).
   */
  onlyStops?: boolean;
}

/**
 * Stop picker with full keyboard support (↑ ↓ Enter Escape), a star action for
 * favourites and the three-character threshold of the original app.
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
  recentStops,
  /** Ortung läuft gerade für dieses Feld — Rückmeldung zeigen statt leer wirken. */
  locating = false,
  bare = false,
  showFavoriteToggle = true,
  onlyStops = false,
}: StopComboboxProps) {
  const t = useT();
  const [query, setQuery] = useState(value?.name ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const { data: rawResults = [], isFetching } = useStops(query, open && !value);
  /* Nur Halte: Adressen, Strassen und POIs fallen hier raus. */
  const results = useMemo(
    () => (onlyStops ? rawResults.filter((stop) => !stop.kind || stop.kind === "stop") : rawResults),
    [rawResults, onlyStops],
  );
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

  // Nie mehr als zwölf Treffer: die Liste bleibt unter der Suchkarte lesbar.
  // Haltestellen stehen als Gruppe oben, innerhalb der Gruppe sortiert quality.
  // Favoriten erscheinen hier grundsätzlich nicht — sie leben als Pills auf der
  // Suchkarte und im Autocomplete nur als Stern-Aktion an der Zeile.
  /*
    Mehr Treffer durchreichen als vorher (12). EFA liefert oft 30+ Vorschläge,
    und der gesuchte Ort steht nicht immer oben: „Vintl“ etwa brachte den
    Bahnhof erst an Position 33, weil zuerst alle Orte mit „Vintl“ im
    Ortsnamen kamen. Die Gruppen sortieren nach `quality`, die Liste ist
    scrollbar.
  */
  const groups: StopGroup[] = useMemo(
    /*
      Erst sortieren, dann abschneiden: sonst fällt ein passender Treffer weg,
      der nur wegen der EFA-Rohreihenfolge weit hinten stand („Bahnhof Vintl“
      kam dort an Position 33).
    */
    () => groupStops(results).map((group) => ({ ...group, items: group.items.slice(0, 8) })),
    [results],
  );
  /*
    Zuletzt gesuchte Haltestellen, wenn das Feld leer ist (Wunsch 31.10.): wer
    die Vorschlagsliste ohne Suchbegriff oeffnet, will meist eine Haltestelle
    wiederverwenden, die er eben gesucht hat. Hoechstens drei, neueste zuerst —
    laengere Listen schieben die Suchmaske nur zu (Wunsch 16.12.).
  */
  const zuletzt = useMemo(() => {
    if (!recentStops || query.trim().length > 0) return [];
    return recentStops.slice(0, 3);
  }, [recentStops, query]);

  /*
    Tastaturweg: Vorschläge UND zuletzt gesuchte Halte stehen in `options`.
    Vorher zählten nur die Gruppen — der Verlauf war damit ausschliesslich mit
    der Maus erreichbar (gemessen 07.12.).
  */
  const options = useMemo(
    () => (groups.length > 0 ? groups.flatMap((group) => group.items) : zuletzt),
    [groups, zuletzt],
  );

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
    if (!open || options.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => (i + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => (i <= 0 ? options.length - 1 : i - 1));
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      pick(options[active]);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <InputField
        value={query}
        placeholder={locating ? t("search.locating") : placeholder}
        aria-label={label}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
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
            <button
              type="button"
              /*
                Vor dem Abholen der Position die eigene Liste schliessen und den
                Suchbegriff verwerfen. Sonst blieb die Vorschlagsliste mit dem
                alten Begriff („Dein Standort“) offen und lief in den
                Leerzustand „Keine Haltestelle gefunden“.
              */
              onClick={() => {
                setQuery("");
                setOpen(false);
                setActive(-1);
                onLocate();
              }}
              aria-label={locating ? t("search.locating") : `${label}: ${t("search.currentPosition")}`}
              title={locating ? t("search.locating") : t("search.currentPosition")}
              aria-busy={locating}
              disabled={locating}
              className={cn(
                "grid size-8 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-black/5",
                // Rückmeldung, solange GPS sucht — sonst wirkt das Feld „hängend“.
                locating && "animate-pulse text-[var(--brand)]",
              )}
            >
              <Icon name="locate-fixed" size={17} />
            </button>
          ) : null
        }
        onClear={() => {
          /*
            X leert das Feld und schließt die Liste; ein Klick ins Feld oeffnet
            sie wieder. Meldet der Aufrufer zusaetzlich `onClear`, weiss er
            davon — der Start ruekt dann auf den eigenen Standort zurueck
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

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t("search.suggestions")}
          /*
            z-[1200]: die Suche steht auf dem Desktop als Spalte über der
            Ergebnisliste (Sheet z-30). z-40 war ein eigener Stacking-Kontext
            darunter — die Vorschläge verschwanden hinter dem Sheet.
            Leaflet endet bei 700, also liegt das Feld-Overlay sicher darüber.
          */
          className={cn(
            "absolute top-full z-[1200] mt-1 overflow-auto rounded-[var(--radius-field)] bg-[var(--surface)] shadow-[var(--shadow-sheet)]",
            // Randlos: die Vorschläge folgen der Feldfläche, nicht dem Text.
            bare ? "-inset-x-2" : "inset-x-0",
            /*
              Nur der Verlauf offen (leeres Feld): hoehere Grenze waere hier
              falsch — drei Eintraege, mehr nicht. Vorher richtete sich die
              Hoehe nach `--suggest-max` (20 rem) und deckte den halben
              Bildschirm samt Suchmaske zu (gemeldet 31.10.).
            */
            groups.length === 0 && zuletzt.length > 0 ? "max-h-64" : "max-h-[var(--suggest-max)]",
          )}
        >
          {zuletzt.length > 0 ? (
            <li>
              <p className="px-4 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                {t("search.groupRecent")}
              </p>
              <ul role="presentation">
                {zuletzt.map((stop, index) => (
                  <li
                    key={`recent-${stop.id}`}
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={index === active}
                    onMouseEnter={() => setActive(index)}
                  >
                    <button
                      type="button"
                      tabIndex={-1}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => pick(stop)}
                      className={cn(
                        "flex w-full items-center gap-3 px-4 py-2.5 text-left text-base text-[var(--ink)] hover:bg-[var(--brand-soft)]",
                        index === active && "bg-[var(--brand-soft)]",
                      )}
                    >
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--canvas)] text-[var(--ink-muted)]">
                        <Icon name="history" size={14} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span title={stop.name} className="block truncate text-base font-medium text-[var(--ink)]">{stop.name}</span>
                        {stop.place ? (
                          <span className="block truncate text-xs text-[var(--ink-muted)]">{stop.place}</span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ) : null}
          {groups.map((group) => (
            <li key={group.kind}>
              <p className="px-4 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{t(group.label)}</p>
              <ul role="presentation">
                {group.items.map((stop) => {
                  const index = options.indexOf(stop);
                  return (
                    <li key={`${group.kind}-${stop.id}`} id={`${listId}-${index}`} role="option" aria-selected={index === active}>
                      {/*
                        Zeile = `div` mit zwei gleichrangigen Knoepfen. Der Stern
                        lag vorher als `span role="button"` IM Zeilenknopf —
                        verschachtelte Bedienelemente sind invalides HTML, und
                        Screenreader erreichten den Stern gar nicht (WCAG 4.1.2).
                      */}
                      <div
                        onMouseEnter={() => setActive(index)}
                        className={cn(
                          "flex w-full items-center gap-1 pr-2 text-base text-[var(--ink)]",
                          index === active && "bg-[var(--brand-soft)]",
                        )}
                      >
                        <button
                          type="button"
                          tabIndex={-1}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => pick(stop)}
                          className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 pr-2 text-left text-base text-[var(--ink)]"
                        >
                          <span
                            className={cn(
                              "grid size-6 shrink-0 place-items-center rounded-full",
                              stop.kind === "stop" || !stop.kind
                                ? "bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                                : "bg-[var(--canvas)] text-[var(--ink-muted)]",
                            )}
                          >
                            <Icon
                              name={stop.kind && stop.kind !== "stop" ? STOP_KIND_ICON[stop.kind] : motIcon(motKind(stop.modes))}
                              size={14}
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span title={stop.name} className="block truncate text-base font-medium text-[var(--ink)]">{stop.name}</span>
                            {stop.place ? <span className="block truncate text-xs text-[var(--ink-muted)]">{stop.place}</span> : null}
                          </span>
                        </button>
                        {showFavoriteToggle && (stop.kind === "stop" || !stop.kind) ? (
                          <button
                            type="button"
                            tabIndex={0}
                            aria-label={
                              favoriteIds.has(stop.id) ? t("search.removeFavorite") : t("search.addFavorite")
                            }
                            title={
                              favoriteIds.has(stop.id) ? t("search.removeFavorite") : t("search.addFavorite")
                            }
                            className={
                              favoriteIds.has(stop.id)
                                ? "grid size-8 shrink-0 place-items-center rounded-full text-[var(--brand-strong)] hover:bg-[var(--brand-soft)]"
                                : "grid size-8 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand-strong)]"
                            }
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                              const next = storage.toggleFavorite(stop);
                              setFavoriteIds(new Set(next.map((entry) => entry.id)));
                            }}
                          >
                            <Icon name={favoriteIds.has(stop.id) ? "star-filled" : "star"} size={16} />
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
          {/*
            Leerzustand nur, wenn wirklich gesucht wurde: Begriff lang genug,
            keine feste Auswahl. Vorher stand „Keine Haltestelle gefunden“
            auch bei „Dein Standort“ im Feld — ein Ortsname, der nie gesucht
            werden konnte.
          */}
          {options.length === 0 && !isFetching && !value && query.trim().length >= 3 && (
            <li className="px-4 py-3 text-sm text-[var(--ink-muted)]">{t("search.noStopFound")}</li>
          )}
          {isFetching && !value && query.trim().length >= 3 && (
            <li className="px-4 py-3 text-sm text-[var(--ink-muted)]">{t("search.searching")}</li>
          )}
        </ul>
      )}
    </div>
  );
}
