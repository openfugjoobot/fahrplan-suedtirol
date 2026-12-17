import { useEffect, useRef } from "react";
import * as ml from "maplibre-gl";

import { stopAtPoint } from "../librePopup";
import { movedTooFar, type LongPressState } from "../longPress";
import type { MapHit } from "../mapHit";
import { shouldRefitOnInsets, type CameraInsets } from "../libreCamera";
import type { MapStop } from "../toMapStops";
import { SOURCE_STOPS } from "./sources";
import { centerStop, type MapPopupControls } from "./useMapPopup";

/**
 * Trefferradius um den Klickpunkt in Pixeln.
 *
 * Finger sind breiter als Mauszeiger; ohne dieses Polster trifft man eine
 * Haltestelle nur mit Glueck. 22 px entspricht grob der halben Fingerbreite
 * und bleibt kleiner als der Abstand zweier benachbarter Punkte bei z16.
 */
const TREFFER_TOLERANZ = 22;

export interface UseMapClickOptions {
  /** Klick auf die freie Karte (Long-Press) — setzt einen Kartenpunkt. */
  onMapClick?: (point: { lat: number; lon: number }) => void;
  /** Haltestelle angetippt (mobil: Maske zu, wie bei einem Kartenklick). */
  onStopClick?: () => void;
  /** Ein Klick: was die Karte getroffen hat (Halt, Cluster oder nichts). */
  onPointClick?: (hit: MapHit) => void;
  /**
   * Schlichtes Tippen auf die freie Karte: nichts getroffen, kein offenes
   * Popup. Die App schliesst darauf z. B. die mobil aufgeklappte Suchmaske
   * (Wunsch 01.12.).
   */
  onMapTap?: () => void;
  popup: MapPopupControls;
  insets: CameraInsets;
}

/**
 * Klick und Long-Press auf der Karte.
 *
 * Klick: erst pruefen, ob eine Haltestelle getroffen wurde. Ohne diese
 * Pruefung setzt jeder Tipp auf einen Punkt zusaetzlich einen Kartenpunkt —
 * in der Leaflet-Variante war genau das ein Fehler.
 *
 * Long-Press: erst halten setzt einen Kartenpunkt. Auf der Leinwand, nicht
 * im MapLibre-`click` — der feuert schon beim kurzen Tipp, und dort liesse
 * sich „gehalten" nicht messen. Der Punkt wird erst gesetzt, wenn der
 * Finger 500 ms still liegt; Wischen bricht ab (Wunsch 12.11.).
 */
export function useMapClick(map: ml.Map | null, options: UseMapClickOptions): void {
  /** Callback in einer Ref: die Karte wird einmal gebaut, der Handler darf
   *  sich trotzdem mit jedem Render aendern. */
  const clickRef = useRef(options.onMapClick);
  clickRef.current = options.onMapClick;
  const pointClickRef = useRef(options.onPointClick);
  pointClickRef.current = options.onPointClick;
  const stopClickRef = useRef(options.onStopClick);
  stopClickRef.current = options.onStopClick;
  const tapRef = useRef(options.onMapTap);
  tapRef.current = options.onMapTap;
  const popupRef = useRef(options.popup);
  popupRef.current = options.popup;
  const insetsRef = useRef(options.insets);
  insetsRef.current = options.insets;
  /*
    Halt, der gerade angetippt wurde und dessen Popup offen ist. Klappt die
    App dabei die Suchmaske zu, aendern sich die Kartenraender erst nach dem
    Klick — dann soll der Halt noch einmal in das (groessere) freie Feld
    zentriert werden, statt an der alten Stelle stehenzubleiben (Wunsch
    17.12.). Ein neuer Klick oder ein Ablauf nach kurzer Zeit raeumt den
    Merker weg.
  */
  const pendingCenterRef = useRef<{
    stop: MapStop & { lat: number; lon: number };
    insets: CameraInsets;
    until: number;
  } | null>(null);
  const insetTop = options.insets.top ?? 0;
  const insetBottom = options.insets.bottom ?? 0;
  const insetLeft = options.insets.left ?? 0;

  useEffect(() => {
    const pending = pendingCenterRef.current;
    if (!map || !pending) return;
    const jetzt = insetsRef.current;
    if (!shouldRefitOnInsets(pending.insets, jetzt)) return;
    if (Date.now() > pending.until) {
      pendingCenterRef.current = null;
      return;
    }
    pending.insets = { ...jetzt };
    centerStop(map, pending.stop, jetzt);
  }, [map, insetTop, insetBottom, insetLeft]);

  useEffect(() => {
    if (!map) return;

    /*
      Mit TREFFER_TOLERANZ statt exakt am Klickpunkt: die Haltestellen sind
      wenige Pixel gross (Groesse bewusst unveraendert), ein Finger ist rund
      40 px breit. Ein exakter Treffer war mit dem Finger praktisch nie zu
      landen — gemeldet am 29.10. („kann nicht antippen"). Leaflet hatte das
      ueber Marker-Icons mit Trefferflaeche geloest; MapLibre kennt das nicht,
      deshalb hier das Rechteck um den Finger.
    */
    const onClick = (e: ml.MapMouseEvent) => {
      // Jeder neue Kartenklick raeumt einen alten Nachzentrier-Merker weg.
      pendingCenterRef.current = null;
      const t = TREFFER_TOLERANZ;
      const box: [ml.PointLike, ml.PointLike] = [
        [e.point.x - t, e.point.y - t],
        [e.point.x + t, e.point.y + t],
      ];

      /*
        Reihenfolge: erst Cluster, dann Einzelpunkt. Beide mit derselben
        Toleranz — ein Tipp auf einen Cluster soll hineinzoomen, statt ins
        Leere zu gehen (bei Leaflet: `clusterclick`, zwei Stufen hinein).

        MapLibre liefert `getClusterExpansionZoom` als PROMISE, nicht als
        Callback wie Mapbox GL JS. Der frueher hier benutzte Callback-Aufruf
        `(id, (err, zoom) => …)` wurde von MapLibre als Promise-Rueckgabe
        verworfen: der Guard `typeof clusterId === "number"` griff, der Aufruf
        lief, aber die Callback-Funktion wurde nie gerufen — deshalb passierte
        beim Tippen auf einen Cluster nichts.

        `queryRenderedFeatures` mit einer Box liefert den dichtesten Treffer
        zuerst nicht garantiert; der Cluster-Layer hat bei gleicher Trefferlage
        Vorrang, weil er zuerst abgefragt wird.
      */
      const cluster = map.queryRenderedFeatures(box, { layers: ["stops-cluster"] });
      /*
        Treffer melden — VOR jeder Reaktion, damit ein Aufrufer weiss, was der
        Klick getroffen hat (Halt, Cluster, nichts). Siehe `mapHit.ts`.
      */
      const gemeldet: MapHit = {
        point: { x: Math.round(e.point.x), y: Math.round(e.point.y) },
        stops: [],
        clusterId: null,
        stop: null,
      };

      if (cluster.length > 0) {
        const props = cluster[0].properties as { cluster_id?: number } | undefined;
        const clusterId = props?.cluster_id;
        gemeldet.clusterId = typeof clusterId === "number" ? clusterId : null;
        pointClickRef.current?.(gemeldet);
        const source = map.getSource(SOURCE_STOPS) as unknown as {
          getClusterExpansionZoom?: (id: number) => Promise<number>;
        };
        stopClickRef.current?.();
        if (typeof clusterId === "number" && source.getClusterExpansionZoom) {
          void source.getClusterExpansionZoom(clusterId).then(
            (zoom) => {
              /*
                MapLibre liefert den Zoom, bei dem der Cluster zerfaellt. Der
                Wert kann ueber `maxZoom` liegen (dann waere die Karte schon
                am Anschlag); deshalb begrenzen. Mindestens eine Stufe hinein,
                damit ein Tipp immer eine sichtbare Reaktion hat.
              */
              const maxZoom = map.getMaxZoom();
              const target = Math.min(
                Math.max(zoom, map.getZoom() + 1),
                Number.isFinite(maxZoom) ? maxZoom : zoom,
              );
              map.easeTo({ center: e.lngLat, zoom: target, duration: 400 });
            },
            () => {
              // Quelle ohne Cluster-Unterstuetzung: wenigstens eine Stufe hinein.
              map.easeTo({
                center: e.lngLat,
                zoom: Math.min(map.getZoom() + 2, map.getMaxZoom()),
                duration: 400,
              });
            },
          );
        } else {
          map.easeTo({
            center: e.lngLat,
            zoom: Math.min(map.getZoom() + 2, map.getMaxZoom()),
            duration: 400,
          });
        }
        return;
      }

      /*
        Steht ein Fahrzeug direkt auf der Haltestelle (Bus am Steig), gewinnt
        das Fahrzeug: der Nutzer hat den Bus angetippt, nicht den Halt. Sonst
        kam immer das Haltestellen-Popup, und das Fahrzeug-Popup war gar nicht
        erreichbar (gemeldet 12.11.).
      */
      /*
        Nur fragen, wenn der Layer existiert: Solange die Fahrzeugschicht aus
        ist, gibt es `vehicles-dot` nicht, und MapLibre warf bei JEDEM Klick
        „The layer 'vehicles-dot' does not exist … cannot be queried“ in die
        Konsole (gemessen 07.12.). Der Klick funktionierte, die Meldung blieb.
      */
      const fahrzeug = map.getLayer("vehicles-dot")
        ? map.queryRenderedFeatures(box, { layers: ["vehicles-dot"] })
        : [];
      if (fahrzeug.length > 0) {
        pointClickRef.current?.(gemeldet);
        return;
      }

      const allStops = map.queryRenderedFeatures(box, {
        layers: ["stops-point"],
      }) as Array<{ properties?: unknown }>;
      const treffer = stopAtPoint(allStops);
      if (treffer) {
        gemeldet.stops = allStops
          .map((halt) => (halt.properties as { id?: unknown } | undefined)?.id)
          .filter((id): id is string => typeof id === "string");
        gemeldet.stop = { id: treffer.id, name: treffer.name, lat: treffer.lat, lon: treffer.lon };
        pointClickRef.current?.(gemeldet);
        stopClickRef.current?.();
        /*
          Erst zentrieren, dann das Popover oeffnen (Wunsch 31.10.): das
          Popup haengt an der Haltestelle und kann am Bildrand halb aus dem
          Bild ragen. Zentriert man zuerst, steht es immer lesbar.

          Der Versatz beruecksichtigt die Suchspalte links und das Blatt unten
          — dieselbe Rechnung wie beim Fokus (`focusX` in `fitPadding`), damit
          die Haltestelle im SICHTBAREN Feld landet, nicht hinter dem Panel.
        */
        const jetzt = insetsRef.current;
        pendingCenterRef.current = {
          stop: treffer,
          insets: { ...jetzt },
          until: Date.now() + 900,
        };
        centerStop(map, treffer, jetzt);
        popupRef.current.openAt(map, treffer);
        return;
      }
      pointClickRef.current?.(gemeldet);
      /* Popup offen? Erst schliessen — ein kurzer Tipp raeumt nur ab.
         Das Fahrzeug-Popup schliesst die Fahrzeugschicht selbst. */
      if (popupRef.current.closeIfOpen()) return;
      /*
        Kein Punkt mehr beim blossen Tippen: der entsteht erst nach bewusstem
        Halten (`pointerdown` unten), sonst landete man beim Wegtippen eines
        Popups ungewollt in der Adresswahl (Wunsch 12.11.).
      */
      /* Nichts getroffen, kein Popup: ein schlichter Tipp. Meldet die App
         nach aussen (mobil schliesst das die Suchmaske). */
      tapRef.current?.();
    };

    map.on("click", onClick);

    /*
      Long-Press auf der Leinwand, siehe oben. Der Timer bricht ab, sobald
      sich der Finger bewegt (`movedTooFar`) — Zoomen und Ziehen bleibt der
      Karte, nur Stillhalten setzt einen Punkt.
    */
    const canvasElement = map.getCanvas();
    let halte: LongPressState | null = null;
    let timer: number | null = null;
    let ausgeloest = false;

    const stopTimer = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      // Nur die primaere Taste und keine Mehrfinger-Geste (Zoomen).
      if (event.button !== 0 || event.isPrimary === false) return;
      const rect = canvasElement.getBoundingClientRect();
      halte = {
        startedAt: performance.now(),
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      };
      ausgeloest = false;
      stopTimer();
      timer = window.setTimeout(() => {
        if (!halte || ausgeloest) return;
        /*
          Auf einem Fahrzeug oder einer Haltestelle setzt ein langes Halten
          keinen Punkt: dort will man das Popup, nicht die Adresswahl. Der
          Klick-Handler der Karte behandelt den Treffer; hier nur abbrechen.
        */
        const t = 12;
        const box: [ml.PointLike, ml.PointLike] = [
          [halte.x - t, halte.y - t],
          [halte.x + t, halte.y + t],
        ];
        const aufTreffer = map.queryRenderedFeatures(box, {
          layers: ["stops-point", "vehicles-dot"].filter((id) => map.getLayer(id)),
        });
        if (aufTreffer.length > 0) return;
        ausgeloest = true;
        const punkt = map.unproject([halte.x, halte.y]);
        clickRef.current?.({ lat: punkt.lat, lon: punkt.lng });
      }, 500);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!halte) return;
      const rect = canvasElement.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (movedTooFar(halte, x, y)) {
        stopTimer();
        halte = null;
      }
    };

    const onPointerUp = () => {
      stopTimer();
      halte = null;
    };

    const onPointerLeave = () => {
      stopTimer();
      halte = null;
    };

    canvasElement.addEventListener("pointerdown", onPointerDown);
    canvasElement.addEventListener("pointermove", onPointerMove);
    canvasElement.addEventListener("pointerup", onPointerUp);
    canvasElement.addEventListener("pointercancel", onPointerUp);
    canvasElement.addEventListener("pointerleave", onPointerLeave);

    return () => {
      stopTimer();
      map.off("click", onClick);
      canvasElement.removeEventListener("pointerdown", onPointerDown);
      canvasElement.removeEventListener("pointermove", onPointerMove);
      canvasElement.removeEventListener("pointerup", onPointerUp);
      canvasElement.removeEventListener("pointercancel", onPointerUp);
      canvasElement.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [map]);
}
