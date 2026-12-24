"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as ml from "maplibre-gl";

import { styleFor } from "@/components/map/styles";
import { addLayers, settleAppLayers } from "@/components/map/hooks/useMapLayers";
import { applyConnection, applyStops } from "@/components/map/hooks/sources";
import { applyDim } from "@/components/map/hooks/useMapRoute";
import { loadStopsInBounds } from "@/components/map/useMapStops";
import { connectionPoints } from "@/components/map/libreCamera";
import { paletteFor } from "@/components/map/stopsLayers";
import { STOPS_ZOOM } from "@/components/map/mapLayer";
import { hideMapFurniture } from "@/components/map/mapA11y";
import { demoRouteHolen, halteIds } from "./demoRoute";
import { useLocale, useT } from "@/i18n/provider";
import type { MapLang } from "@/components/map/styles";
import type { Layer } from "@/components/map/mapLayer";
import type { MapStop } from "@/components/map/toMapStops";
import type { Connection } from "@/domain/connection";

/**
 * Kartenvorschau auf der Landing Page — dieselbe Karte wie in der
 * Fahrplanauskunft, nur ohne Aktionen.
 *
 * Aufbau bewusst NICHT nachgebaut: Quellen und Layer (`addLayers`),
 * Reihenfolge (`settleAppLayers`), Palette (`paletteFor`), Stil (`styleFor`),
 * Haltestellen (`loadStopsInBounds`/`applyStops`) und die Beispielverbindung
 * (`applyConnection`/`applyDim`) kommen aus `MapView`. Zwei Bauweisen
 * derselben Sache laufen immer auseinander — die Vorschau hatte am 31.10. als
 * eigene Kopie schon keine Cluster und keine Beschriftung, und am 24.12. noch
 * eine eigene Demo-Linie ohne Fussweg-Punktierung.
 *
 * Bedienung: Ziehen und Zoomen an. Klicks, Doppelklick, Tastatur, Rollen und
 * Drehen aus — niemand soll hier versehentlich einen Kartenpunkt setzen.
 * Beim Verschieben und Zoomen werden die Haltestellen nachgeladen, wie in der
 * App.
 */
/** Abstand, den der Kartenausschnitt um die Route freilässt. */
export type MapFitPadding = number | { top: number; right: number; bottom: number; left: number };

export function MapPreview({
  fitPadding = 48,
  connection = null,
}: {
  fitPadding?: MapFitPadding;
  /** Aktuelle Verbindung aus dem Ring; `null` zeigt die Demo-Route. */
  connection?: Connection | null;
}) {
  const t = useT();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const locale = useLocale();

  /* Erst im Browser zeichnen: ohne WebGL bleibt der Rahmen leer, statt die
     ganze Landing Page mit „WebGL2 is required" abzubrechen. */
  const [bereit, setBereit] = useState(false);
  useEffect(() => setBereit(true), []);
  /*
    Meldet, wenn der Stil steht. Bis dahin zeigt der Rahmen einen Hinweis statt
    einer leeren Flaeche — im Review (07.12.) stand die Karte nach 2,5 s noch
    weiss da, ohne dass jemand wusste, ob noch etwas kommt.
  */
  const [geladen, setGeladen] = useState(false);

  /* Dunkelzustand vom `<html>` — dieselbe Quelle wie Marke und App-Schalter. */
  const [dunkel, setDunkel] = useState(false);
  useEffect(() => {
    const lesen = () => setDunkel(document.documentElement.dataset.theme === "dark");
    lesen();
    const beobachter = new MutationObserver(lesen);
    beobachter.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => beobachter.disconnect();
  }, []);

  const mapRef = useRef<ml.Map | null>(null);
  /*
    Zuletzt geholte Beispielverbindung. Als Ref, weil der Kartenaufbau in einem
    eigenen Effekt läuft: kommt die Antwort vor `load`, muss der Aufbau sie
    nachziehen (dasselbe Muster wie `latestData` in der App).
  */
  const demoRouteRef = useRef<Connection | null>(null);
  /** Die vom Ring gewählte Verbindung; sie schlägt die Demo-Route. */
  const selectedRef = useRef<Connection | null>(connection);
  selectedRef.current = connection;
  /** Zuletzt gezeichnete Haltestellen — die `active`-Marke hängt an der Route. */
  const stopsRef = useRef<MapStop[]>([]);
  /** Haltestellen der Beispielverbindung: nur sie bleiben voll deckend. */
  const aktiveRef = useRef<string[]>([]);
  /** Laufende Haltestellen-Anfrage: nur die letzte Antwort darf zeichnen. */
  const stopsRunRef = useRef(0);
  /** Aktueller Stil — die Route wird auch nach einem Theme-Wechsel neu gemalt. */
  const stilRef = useRef<Layer>(dunkel ? "contrast" : "standard");
  stilRef.current = dunkel ? "contrast" : "standard";

  /**
   * Beispielverbindung zeichnen (oder wegräumen) — dieselben Ebenen wie in
   * der Auskunft, inklusive Dämpfung der Umgebung.
   */
  const zeichne = useCallback((map: ml.Map, stil: Layer, connection: Connection | null) => {
    aktiveRef.current = halteIds(connection);
    applyConnection(map, connection);
    applyDim(map, Boolean(connection), paletteFor(stil));
    /*
      Die `active`-Marke sitzt in der Haltestellen-Quelle, nicht im Layer:
      nach dem ersten Laden der Demo-Linie müssen die Punkte neu geschrieben
      werden, sonst bliebe die Dämpfung wirkungslos.
    */
    applyStops(map, stopsRef.current, aktiveRef.current);
    verbindungEinpassen(map, connection, fitPadding);
  }, [fitPadding]);

  /* Einmal je Sprache holen; bei jedem Seitenaufruf ist es ohnehin neu. */
  useEffect(() => {
    let abbruch = false;
    void demoRouteHolen(locale).then((verbindung) => {
      if (abbruch) return;
      demoRouteRef.current = verbindung;
      const map = mapRef.current;
      if (map && !selectedRef.current) zeichne(map, stilRef.current, verbindung);
    });
    return () => {
      abbruch = true;
    };
  }, [locale, zeichne]);

  useEffect(() => {
    if (!bereit || !containerRef.current) return;

    /* Derselbe Worker wie in `MapView`: der Next-Build kopiert ihn nicht. */
    if (typeof ml.setWorkerUrl === "function") {
      ml.setWorkerUrl("/maplibre-gl-worker.mjs");
    }

    const stil: Layer = dunkel ? "contrast" : "standard";
    const MapCtor = (ml as unknown as { Map: typeof ml.Map }).Map;
    let map: ml.Map;
    try {
      map = new MapCtor({
        container: containerRef.current,
        style: styleFor(stil, locale as MapLang),
        center: [11.3548, 46.4983],
        zoom: 15,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        keyboard: false,
        doubleClickZoom: false,
        boxZoom: false,
        rollEnabled: false,
        attributionControl: { compact: true },
      });
    } catch {
      /* Kein WebGL: nichts zeichnen, der Rahmen bleibt leer. */
      return;
    }

    map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
    // Debug-Handle wie in `useMapInstance`: im WebGL laesst sich sonst nicht
    // pruefen, ob eine Quelle Daten hat oder ein Layer existiert.
    (window as unknown as { __map?: ml.Map }).__map = map;
    // Die Vorschau ist ein Bild der Karte: Maßstab, Logo und Zoomknöpfe
    // sollen Screenreader nicht vorlesen.
    hideMapFurniture(map);

    const meldeGeladen = () => setGeladen(true);
    if (map.isStyleLoaded()) meldeGeladen();
    else map.once("load", meldeGeladen);

    /**
     * Haltestellen im sichtbaren Ausschnitt holen und in die Quelle legen.
     *
     * Dieselbe Rechnung wie in der Auskunft (`loadStopsInBounds`: 1,5×
     * Vorlauf, Mindest- und Höchstradius), damit Vorschau und App denselben
     * Satz Punkte clustern. Unter `STOPS_ZOOM` bleibt die Quelle leer.
     */
    const nachladen = async () => {
      const run = ++stopsRunRef.current;
      const zoom = map.getZoom();
      if (zoom < STOPS_ZOOM) {
        stopsRef.current = [];
        applyStops(map, [], aktiveRef.current);
        return;
      }
      const b = map.getBounds();
      const bounds = {
        minLat: b.getSouth(),
        minLon: b.getWest(),
        maxLat: b.getNorth(),
        maxLon: b.getEast(),
      };
      try {
        const stops = await loadStopsInBounds(bounds, zoom, locale);
        // Ein neuerer Lauf hat übernommen — diese Antwort ist veraltet.
        if (run !== stopsRunRef.current) return;
        stopsRef.current = stops;
        applyStops(map, stops, aktiveRef.current);
      } catch {
        /*
          Ohne Haltestellen bleibt der Stadtplan — kein Grund für eine
          Fehlermeldung auf der Landing Page. Alte Punkte stehen weiter.
        */
      }
    };

    const aufbauen = () => {
      addLayers(map, paletteFor(stil));
      settleAppLayers(map);
      zeichne(map, stil, selectedRef.current ?? demoRouteRef.current);
      void nachladen();
    };

    if (map.isStyleLoaded()) aufbauen();
    else map.once("load", aufbauen);

    /* Nachladen beim Verschieben und Zoomen — wie in der App, ohne Entprellung
       reicht hier: die Karte ist eine Vorschau, kein Werkzeug. */
    const onMoveEnd = () => void nachladen();
    map.on("moveend", onMoveEnd);

    mapRef.current = map;
    return () => {
      map.off("moveend", onMoveEnd);
      // Laufende Haltestellen-Antwort darf die entfernte Karte nicht mehr schreiben.
      stopsRunRef.current += 1;
      map.remove();
      mapRef.current = null;
    };
    // `dunkel` bewusst NICHT dabei: Stilwechsel macht der eigene Effekt unten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bereit, locale, zeichne]);

  /*
    Neue oder zurückgesetzte Auswahl: sofort die aktuelle Verbindung malen.
    Ohne Auswahl fällt die Karte auf die Demo-Route zurück.
  */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    zeichne(map, stilRef.current, connection ?? demoRouteRef.current);
  }, [connection, zeichne]);

  /*
    Theme-Wechsel: nur den Stil tauschen, nicht die Karte neu bauen — sonst
    spraenge die Vorschau zurueck auf Bozen. `setStyle` raeumt Quellen und Layer
    weg, deshalb danach neu aufbauen und die Haltestellen sofort nachladen.
  */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const stil: Layer = dunkel ? "contrast" : "standard";
    if (map.getStyle()?.name === stil) return;
    map.setStyle(styleFor(stil, locale as MapLang));
    map.once("styledata", () => {
      addLayers(map, paletteFor(stil));
      settleAppLayers(map);
      zeichne(map, stil, selectedRef.current ?? demoRouteRef.current);
      map.fire("moveend");
    });
  }, [dunkel, locale, zeichne]);

  return (
    <>
      {/*
        Ladezustand in der Sprache der App: die Routenlinie aus dem Hero als
        Platzhalter, darunter ein Status. Verschwindet, sobald der Stil steht —
        die Karte selbst bleibt darunter unverändert.
      */}
      {!geladen ? (
        <div className="fp-landing__mapLoading" role="status" aria-live="polite">
          <span className="fp-mapMotif" aria-hidden="true">
            <span className="fp-mapMotif__line" />
            <span className="fp-mapMotif__dot" style={{ left: "0%" }} />
            <span className="fp-mapMotif__dot" style={{ left: "50%" }} />
            <span className="fp-mapMotif__dot" style={{ left: "100%" }} />
          </span>
          <span className="fp-landing__mapLoadingText">{t("map.loading")}</span>
        </div>
      ) : null}
    <div
      ref={containerRef}
      className="fp-landing__map"
      role="region"
      aria-label={t("landing.mapPreview")}
    />
    </>
  );
}

/**
 * Ausschnitt auf die aktuelle Verbindung legen — einmal je Verbindung.
 *
 * Sonst springt die Karte bei jedem Theme-Wechsel und jeder neuen Antwort
 * zurueck nach Bozen, waehrend der Nutzer gerade woanders hinschaut. Die
 * Markierung sitzt am Map-Objekt, nicht am React-Ref: sie muss einen
 * Stilwechsel ueberleben. Der Schlüssel unterscheidet Demo und Auswahl, damit
 * „Zurücksetzen“ wieder die Demo-Route einpasst.
 */
function verbindungEinpassen(
  map: ml.Map,
  connection: Connection | null,
  padding: MapFitPadding,
): void {
  const punkte = connectionPoints(connection);
  if (punkte.length < 2) return;
  const schluessel = connection
    ? connection.legs
        .map(
          (leg) =>
            `${leg.line}|${leg.path ?? ""}|${leg.departure?.planned ?? ""}|${leg.arrival?.planned ?? ""}`,
        )
        .join("~")
    : "demo";
  const flag = map as unknown as { _fitKey?: string };
  if (flag._fitKey === schluessel) return;
  flag._fitKey = schluessel;

  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of punkte) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  map.fitBounds(
    [
      [minLon, minLat],
      [maxLon, maxLat],
    ],
    { padding, duration: 0, maxZoom: 15.5 },
  );
}
