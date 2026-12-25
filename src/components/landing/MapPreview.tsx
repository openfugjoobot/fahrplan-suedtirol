"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as ml from "maplibre-gl";

import { styleFor } from "@/components/map/styles";
import { addLayers, settleAppLayers } from "@/components/map/hooks/useMapLayers";
import { applyConnection, applyStops } from "@/components/map/hooks/sources";
import { applyDim } from "@/components/map/hooks/useMapRoute";
import { loadStopsInBounds } from "@/components/map/useMapStops";
import { connectionPoints, fitRoute, ROUTE_MARGIN } from "@/components/map/libreCamera";
import { paletteFor } from "@/components/map/stopsLayers";
import { STOPS_ZOOM } from "@/components/map/mapLayer";
import { hideMapFurniture } from "@/components/map/mapA11y";
import { useVehicles } from "@/hooks/useVehicles";
import { clusterVehicles } from "@/components/map/vehicleClusters";
import { addVehicleImages, ensureLineLabels } from "@/components/map/vehicleIcons";
import {
  VEHICLES_CLUSTER_SOURCE,
  VEHICLES_SOURCE,
  clustersToFeatures,
  ensureVehicleLayers,
  paletteFor as fahrzeugPalette,
  vehiclesToFeatures,
} from "@/components/map/vehiclesLayers";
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

  /*
    Fahrzeuge: dieselbe Quelle wie in der Auskunft, im selben Takt (5 s).
    Auf der Landing Page gibt es keinen Schalter — die Vorschau zeigt sie
    immer (Wunsch 25.12.), so wie die Karte in der App mit eingeschaltetem
    Fahrzeug-Layer aussieht. Gezeichnet wird `setData` auf der GeoJSON-Quelle,
    nicht als Marker.
  */
  const { data: vehicles = [] } = useVehicles(true);
  const vehiclesRef = useRef(vehicles);
  vehiclesRef.current = vehicles;

  /**
   * Fahrzeugpunkte in die Quellen schreiben.
   *
   * Cluster-Rechnung wie in der App (`clusterVehicles`): ab z15 stehen
   * Einzelfahrzeuge, darunter Sammelpunkte. Die Karte wird hier nur
   * verschoben und gezoomt, deshalb reicht der aktuelle Zoom beim Aufruf.
   */
  const zeichneFahrzeuge = useCallback((map: ml.Map, palette: ReturnType<typeof fahrzeugPalette>) => {
    const clusters = clusterVehicles(vehiclesRef.current, map.getZoom());
    const einzeln = vehiclesToFeatures(
      clusters.flatMap((cluster) => (cluster.vehicle ? [cluster.vehicle] : [])),
      palette,
    );
    const sammel = clustersToFeatures(clusters);
    (map.getSource(VEHICLES_SOURCE) as ml.GeoJSONSource | undefined)?.setData(einzeln);
    (map.getSource(VEHICLES_CLUSTER_SOURCE) as ml.GeoJSONSource | undefined)?.setData(sammel);
    /*
      Liniennummern sind eigene Bilder je Linie. Neue Linien tauchen im Lauf
      des Tages auf; ohne das Nachziehen bliebe der Punkt ohne Nummer.
    */
    void ensureLineLabels(
      map,
      einzeln.features.map((feature) => feature.properties.line),
      palette.lines.bus,
      palette.pinSurface,
    );
  }, []);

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
      /*
        Fahrzeug-Layer VOR `settleAppLayers`: die Stapelreihenfolge dort legt
        Busse und Züge nach oben, fehlende Layer werden übersprungen.
      */
      ensureVehicleLayers(map, fahrzeugPalette(stil));
      void addVehicleImages(map, {
        bus: fahrzeugPalette(stil).lines.bus,
        train: fahrzeugPalette(stil).lines.train,
      }).catch(() => {
        /* Ohne Bild bleibt der Halo — ein Symbolfehler darf die Karte nicht mitreißen. */
      });
      settleAppLayers(map);
      zeichne(map, stil, selectedRef.current ?? demoRouteRef.current);
      zeichneFahrzeuge(map, fahrzeugPalette(stil));
      void nachladen();
    };

    if (map.isStyleLoaded()) aufbauen();
    else map.once("load", aufbauen);

    /*
      Nachladen beim Verschieben und Zoomen — wie in der App, ohne Entprellung
      reicht hier: die Karte ist eine Vorschau, kein Werkzeug.
    */
    const onMoveEnd = () => void nachladen();
    map.on("moveend", onMoveEnd);
    /* Cluster hängen am Zoom; erst am Ende der Geste rechnen. */
    const onZoomEnd = () => zeichneFahrzeuge(map, fahrzeugPalette(stilRef.current));
    map.on("zoomend", onZoomEnd);

    mapRef.current = map;
    return () => {
      map.off("moveend", onMoveEnd);
      map.off("zoomend", onZoomEnd);
      // Laufende Haltestellen-Antwort darf die entfernte Karte nicht mehr schreiben.
      stopsRunRef.current += 1;
      map.remove();
      mapRef.current = null;
    };
    // `dunkel` bewusst NICHT dabei: Stilwechsel macht der eigene Effekt unten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bereit, locale, zeichne, zeichneFahrzeuge]);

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
    Neue Fahrzeugpositionen (alle 5 s): sofort in die Quellen schreiben.
    `geladen` ist die Bedingung, weil vor dem Stilaufbau noch keine Quelle
    existiert — der Aufbau selbst zeichnet den ersten Stand.
  */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geladen) return;
    zeichneFahrzeuge(map, fahrzeugPalette(stilRef.current));
  }, [vehicles, geladen, zeichneFahrzeuge]);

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
      ensureVehicleLayers(map, fahrzeugPalette(stil));
      void addVehicleImages(map, {
        bus: fahrzeugPalette(stil).lines.bus,
        train: fahrzeugPalette(stil).lines.train,
      }).catch(() => {});
      settleAppLayers(map);
      zeichne(map, stil, selectedRef.current ?? demoRouteRef.current);
      zeichneFahrzeuge(map, fahrzeugPalette(stil));
      map.fire("moveend");
    });
  }, [dunkel, locale, zeichne, zeichneFahrzeuge]);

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
 *
 * Eingepasst wird ueber `fitRoute` — also mit derselben Fahrt und denselben
 * Regeln wie in der Auskunft. Vorher stand hier `map.fitBounds`, das einen
 * eigenen Sprung (Dauer 0) und eine eigene Zoom-Grenze hatte; Vorschau und App
 * fuhren damit sichtbar verschieden.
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

  const insets = insetsForFitPadding(padding);
  fitRoute(map, punkte, insets, 15.5);
}

/**
 * `MapFitPadding` (Abstand Route↔Kartenrand) in die Insets uebersetzen, die
 * `fitRoute` versteht.
 *
 * `routeFitBox` legt `ROUTE_MARGIN` ZUSAETZLICH zu den Insets frei; damit der
 * hier zugesagte Abstand stimmt, wird er vorher abgezogen. `right` gibt es in
 * den Insets nicht: eingepasst wird in den Streifen zwischen Suchspalte links
 * und Blatt unten, der rechte Rand ist der Kartenrand.
 */
function insetsForFitPadding(padding: MapFitPadding) {
  const seite = (wert: number) => Math.max(0, wert - ROUTE_MARGIN);
  if (typeof padding === "number") {
    const rand = seite(padding);
    return { left: rand, top: rand, bottom: rand };
  }
  return {
    left: seite(padding.left),
    top: seite(padding.top),
    bottom: seite(padding.bottom),
  };
}
