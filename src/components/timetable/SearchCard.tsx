"use client";

import type { RefObject } from "react";
import { useState } from "react";
import type { Stop } from "@/domain/stop";
import type { SearchFormValue } from "@/components/search/SearchSheet";
import type { RingSearchMeta } from "@/components/search/RingSearch";
import { cn } from "@/lib/cn";
import { MAP_OVERLAY } from "@/lib/sheetMarkers";
import { RingSearch } from "@/components/search/RingSearch";
import { SearchSheet } from "@/components/search/SearchSheet";
import { SearchModeIndicator } from "@/components/search/SearchModeIndicator";
import type { SearchMode } from "@/components/search/searchMode";
import type { SearchModeSwipe } from "@/components/search/useSearchModeSwipe";

/**
 * Die Suchkarte: Ring oder Maske, je nach Vorliebe, mit Wischwechsel.
 * Stand vorher als 170 Zeilen JSX in `TimetableApp` zwischen Kartenverdrahtung
 * und Blättern. Sie ist eine eigene Einheit: was sie braucht, sind Zustand und
 * Rückrufe — keinen Zugriff auf Karte, Tarife oder Begleiter.
 * Das Wischen (`modeSwipe`) und die Karten-Referenz (`cardRef`) bleiben beim
 * Aufrufer: er misst die Karte für die Chrome-Höhe und entscheidet, wann
 * gewischt werden darf.
 */
export interface SearchCardProps {
  /** Offene Meldungen liegen über allem — die Suchkarte ist dann nicht da. */
  messagesOpen: boolean;
  /** Für die Höhenmessung des Aufrufers. */
  cardRef: RefObject<HTMLDivElement | null>;

  searchMode: SearchMode;
  searchExpanded: boolean;
  ringCompact: boolean;
  maskCompact: boolean;
  modeSwitched: boolean;
  modeDirection: "left" | "right";
  modeSwipe: SearchModeSwipe;
  /** Wechsel-Animation zu Ende (der Aufrufer schaltet das Merkmal ab). */
  onModeSwitchEnd: () => void;
  onSwitchMode: (mode: SearchMode) => void;

  /** Eigener Standort als Mitte des Rings. */
  ringHere: Stop | null;
  form: SearchFormValue | null;
  locationError: boolean;
  locating: "start" | "target" | null;
  onLocate: (feld: "start" | "target") => void;
  onLocateHere: () => void;
  onClearStart: () => void;
  onFormChange: (value: SearchFormValue) => void;
  onSearch: (value: SearchFormValue, still?: boolean) => void;
  onTriggers: (withTarget: boolean) => void;
  onTriggeredStill: () => void;
  onRingSearch: (from: Stop, to: Stop, meta: RingSearchMeta) => void;
  onRingOptionsChange: (meta: RingSearchMeta) => void;
  onRingDepartures: (stop: Stop, meta: RingSearchMeta) => void;
  onTrayOpen: (offen: boolean) => void;
  /** Leiste antippen: Ring aufklappen (Zuklapp-Merker loesen). */
  onRingExpand: () => void;
  /** Maske antippen: aufklappen. */
  onMaskExpand: () => void;
  onRememberField: (feld: "start" | "target") => void;
}

export function SearchCard({
  messagesOpen,
  cardRef,
  searchMode,
  searchExpanded,
  ringCompact,
  maskCompact,
  modeSwitched,
  modeDirection,
  modeSwipe,
  onModeSwitchEnd,
  onSwitchMode,
  ringHere,
  form,
  locationError,
  locating,
  onLocate,
  onLocateHere,
  onClearStart,
  onFormChange,
  onSearch,
  onTriggers,
  onTriggeredStill,
  onRingSearch,
  onRingOptionsChange,
  onRingDepartures,
  onTrayOpen,
  onRingExpand,
  onMaskExpand,
  onRememberField,
}: SearchCardProps) {
  /*
    Suchfeld der Schnellwahl offen: der Modus-Indikator am Kartenfuss weicht.
    Ein Wechsel wuerde die laufende Eingabe verwerfen; ausserdem stand er mit
    der Liste darunter wie ein Fremdkoerper (Sichtcheck 22.12.).
  */
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <>
      {/*
          Bei offenen Meldungen ist die Suchmaske komplett aus: die Meldungen nehmen den ganzen Blattbereich ein,
          ein halb sichtbares Formular darueber waere nur im Weg. Das
          Ausblenden statt Deaktivieren ist auch die ehrlichere Loesung
          fuer Screenreader: nicht vorhanden statt „deaktiviert".
        */}
        {!messagesOpen ? (
          <div ref={cardRef} className="w-full p-2 max-md:flex max-md:min-h-0 max-md:max-h-full max-md:flex-col md:p-0">
            {/*
              Das weisse Panel bleibt stehen; nur der Inhalt darin wischt.
              Beschnitten wird nur waehrend der Geste/Animation, damit
              Vorschlagslisten im Normalzustand ueber die Karte ragen
              duerfen.
            */}
            <div
              data-testid="search-panel"
              className={cn(
                "relative w-full rounded-[var(--radius-sheet)] bg-[var(--surface)] shadow-[var(--shadow-sheet)]",
                /*
                  Mobil eine Spalte mit Höhenbremse: die Karte endet spätestens
                  an der Unterkante des Bildschirms. Nicht aber
                  `overflow-hidden` — Vorschlagslisten der Ortssuche dürfen
                  weiter über die Karte hinausragen. Schrumpfen darf innen
                  allein das Filterfeld.
                */
                "max-md:flex max-md:min-h-0 max-md:flex-col",
                (modeSwitched || modeSwipe.dragging || modeSwipe.settling) && "overflow-hidden",
              )}
            >
              <div
                key={searchMode}
                data-mode={searchMode}
                data-dir={modeDirection}
                {...{ [MAP_OVERLAY]: "" }}
                {...modeSwipe.bind}
                style={modeSwipe.style}
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget) onModeSwitchEnd();
                }}
                className={cn(
                  "pointer-events-auto touch-pan-y transition-transform duration-[var(--motion-base)] ease-[var(--ease-out)] max-md:flex max-md:min-h-0 max-md:flex-col",
                  modeSwitched && "fp-mode-in",
                  modeSwipe.dragging && "transition-none",
                )}
              >
                {searchMode === "ring" ? (
                  <RingSearch
                    here={ringHere}
                    /* Zuklappen NUR wenn eine Suche angezeigt wird — nicht beim
                       Start-Ortungs-Collapse (der den Ring sonst sofort zuklappt). */
                    compact={ringCompact}
                    /* Zugeklappt bleiben Start/Ziel eingekreist und verbunden. */
                    fromId={form?.from?.id ?? null}
                    toId={form?.to?.id ?? null}
                    /*
                      Die Halte selbst mitgeben: „Uhrzeit/Filter geaendert"
                      sucht damit auch dann neu, wenn Start oder Ziel nicht am
                      Ring liegt (aus Maske/Karte).
                    */
                    fromStop={form?.from ?? null}
                    toStop={form?.to ?? null}
                    onExpand={onRingExpand}
                    onSwitchMode={() => onSwitchMode("mask")}
                    onTrayOpen={onTrayOpen}
                    onPickerOpen={setPickerOpen}
                    onShowMask={() => onSwitchMode("mask")}
                    /* Doppeltipp auf einen Kreis: Abfahrten von dort. */
                    /* Mitte noch unbekannt: erneut orten statt suchen. */
                    onLocateHere={onLocateHere}
                    locationError={locationError}
                    onDepartures={onRingDepartures}
                    onSearch={onRingSearch}
                    /* Verkehrsmittelfilter: mit dem aktuellen Start/Ziel
                       sofort neu suchen, wie in der Maske. */
                    onOptionsChange={onRingOptionsChange}
                  />
                ) : (
                  <SearchSheet
                    // Kontrolliert: was in form steht, steht in den Feldern.
                    initial={form ?? undefined}
                    onChange={onFormChange}
                    onSubmit={onSearch}
                    onTriggered={onTriggers}
                    onTriggeredStill={onTriggeredStill}
                    /* Uhrzeit oder Filter offen: Sheets weg, Maske hat den Platz. */
                    onTrayOpen={onTrayOpen}
                    onSwitchMode={() => onSwitchMode("ring")}
                    onLocate={onLocate}
                    /*
                      X im Startfeld: Karte zurueck auf den eigenen Standort.
                      Ohne diesen Weg blieb sie auf der alten Haltestelle stehen.
                    */
                    onClearStart={onClearStart}
                    /*
                      Welches Feld zuletzt beruehrt wurde, entscheidet beim
                      naechsten Kartenpunkt, wohin er geht.
                    */
                    onFeldWechsel={(feld) => onRememberField(feld)}
                    locating={locating}
                    locationError={locationError}
                    compact={maskCompact}
                    // Tipp auf die Maske: aufklappen, Sheets auf peek.
                    onExpandRequest={onMaskExpand}
                  />
                )}
              </div>
              {/*
                Der Indikator liegt ausserhalb des gewischten Inhalts im
                festen Panel: er bleibt stehen, waehrend die Maske
                darueber hin und her gleitet.
              */}
              {searchExpanded && !pickerOpen ? (
                <SearchModeIndicator
                  mode={searchMode}
                  onSwitch={() => onSwitchMode(searchMode === "ring" ? "mask" : "ring")}
                />
              ) : null}
            </div>
          </div>
        ) : null}
    </>
  );
}
