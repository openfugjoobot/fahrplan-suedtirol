"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as ml from "maplibre-gl";

import { addVehicleImages } from "./vehicleIcons";
import {
  VEHICLES_DOT_LAYER,
  VEHICLES_HALO_LAYER,
  VEHICLES_LABEL_LAYER,
  VEHICLES_SOURCE,
  ensureVehicleLayers,
  paletteFor,
  vehiclesToFeatures,
} from "./vehiclesLayers";
import { openVehiclePopup, type VehiclePopupHandle } from "./libreVehiclePopup";
import { pickVehicleId } from "./pickVehicle";
import { useT } from "@/i18n/provider";
import { useVehicles, useVehicleStop } from "@/hooks/useVehicles";
import type { Layer } from "./mapLayer";

/**
 * Fahrzeugpositionen als eigene Schicht über der Karte.
 *
 * Warum nicht als Prop durch `MapView.maplibre.tsx`: die Karte wird dort genau
 * einmal gebaut (ein Effekt, ~700 Zeilen). Fahrzeuge ändern sich alle 5 s; ein
 * eigenes Abonnement auf demselben `map`-Objekt hält beides auseinander und
 * lässt den Kartenaufbau unangetastet.
 *
 * Kein DOM je Fahrzeug: `setData` auf einer GeoJSON-Quelle. Bei ~290 Fahrzeugen
 * und 5 s wären eigene Marker hunderte Layout-Vorgänge pro Tick.
 *
 * Klick: eigene Handler auf den Fahrzeug-Layern, damit weder der Haltestellen-
 * noch der Kartenklick sie schluckt. `map.off(...)` beim Abbau ist Pflicht —
 * die Karte lebt länger als diese Komponente (Kartentyp-Wechsel).
 */
export function VehicleOverlay({
  map,
  vehiclesOn,
  layer,
}: {
  map: ml.Map | null;
  vehiclesOn: boolean;
  layer: Layer;
}) {
  const t = useT();
  const palette = paletteFor(layer);
  const { data: vehicles = [], isError } = useVehicles(vehiclesOn);

  const popupRef = useRef<VehiclePopupHandle | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  // --- Stil: Bilder und Layer -------------------------------------------------
  useEffect(() => {
    if (!map || !vehiclesOn) return;
    /*
      NICHT über ein "schon erledigt"-Flag abkürzen: `style.load` feuert nach
      einem Stilwechsel erneut, und dann sind Quelle und Layer weg. `ensure*`
      prüft selbst, ist also idempotent.
    */
    const setup = () => {
      ensureVehicleLayers(map, palette);
      // Layer zuerst: der Klick-Handler und `setData` brauchen die Quelle,
      // auch wenn die Bilder noch dekodieren.
      void addVehicleImages(map, { bus: palette.lines.bus, train: palette.lines.train }).catch(
        () => {
          // Ohne Bild bleibt der Halo sichtbar — ein Fehler beim Symbol darf
          // die Karte nicht mitreißen.
        },
      );
    };
    if (map.isStyleLoaded()) setup();
    map.on("style.load", setup);
    return () => {
      map.off("style.load", setup);
    };
  }, [map, vehiclesOn, palette]);

  // --- Daten -----------------------------------------------------------------
  const features = useMemo(() => vehiclesToFeatures(vehicles, palette), [vehicles, palette]);
  useEffect(() => {
    if (!map) return;
    const source = map.getSource(VEHICLES_SOURCE) as ml.GeoJSONSource | undefined;
    source?.setData(features);
  }, [map, features, vehiclesOn]);

  // --- Klick ------------------------------------------------------------------
  useEffect(() => {
    if (!map || !vehiclesOn) return;
    const handlers = [VEHICLES_DOT_LAYER, VEHICLES_HALO_LAYER, VEHICLES_LABEL_LAYER];
    const onEnter = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const onLeave = () => {
      map.getCanvas().style.cursor = "";
    };
    const onClick = (event: ml.MapMouseEvent) => {
      if (!map.getLayer(VEHICLES_DOT_LAYER)) return;
      // Etwas großzügiger als der sichtbare Punkt: ein Finger trifft sonst
      // keine 16 px.
      const box: [ml.PointLike, ml.PointLike] = [
        [event.point.x - 14, event.point.y - 14],
        [event.point.x + 14, event.point.y + 14],
      ];
      const hit = map.queryRenderedFeatures(box, {
        layers: handlers.filter((id) => map.getLayer(id)),
      });
      const id = pickVehicleId(hit as Array<{ id?: unknown; properties?: unknown }>);
      if (!id) return;
      // Klicks auf andere Layer (Haltestelle, Route) nicht doppelt auslösen.
      event.originalEvent?.stopPropagation?.();
      setOpenId(id);
    };
    for (const id of handlers) {
      map.on("mouseenter", id, onEnter);
      map.on("mouseleave", id, onLeave);
      map.on("click", id, onClick);
    }
    /*
      Zusätzlich am Kartenklick selbst: MapLibres Layer-Klick feuert nur, wenn
      seine eigene Trefferprüfung den Punkt findet — bei 16-px-Grafiken tut sie
      das auf schmalen Bildschirmen nicht zuverlässig. Hier entscheidet die
      Abfrage MIT Toleranz; sie ist die Wahrheit.
    */
    map.on("click", onClick);
    return () => {
      map.off("click", onClick);
      for (const id of handlers) {
        map.off("mouseenter", id, onEnter);
        map.off("mouseleave", id, onLeave);
        map.off("click", id, onClick);
      }
    };
  }, [map, vehiclesOn]);

  // --- Popup: mitwandern ------------------------------------------------------
  const openVehicle = vehicles.find((v) => v.id === openId) ?? null;
  const openStopRef = openVehicle?.nextStopRef ?? null;
  const { data: stop } = useVehicleStop(openStopRef);

  useEffect(() => {
    if (!map) return;
    if (!openVehicle) {
      popupRef.current?.close();
      popupRef.current = null;
      return;
    }
    if (!popupRef.current) {
      popupRef.current = openVehiclePopup(map, openVehicle, {
        label: t,
        stopName: stop?.name ?? null,
      });
    } else {
      /*
        `stopName` bei JEDEM Tick explizit uebergeben, nicht auf den Wert beim
        Oeffnen verlassen: faehrt der Bus weiter, ist `openVehicle` ein neues
        Objekt, `stop` aber noch das alte (React Query) oder schon das neue —
        ohne den expliziten Wert blieb das Popup am alten Halt stehen.
      */
      popupRef.current.update(openVehicle, stop?.name ?? null);
    }
  }, [map, openVehicle, stop, t]);

  // Verschwindet die Fahrt aus dem Feed, ist die Position eingefroren — Popup
  // zu, statt eine falsche Stelle zu zeigen.
  useEffect(() => {
    if (openId && vehiclesOn && !isError && !vehicles.some((v) => v.id === openId)) {
      setOpenId(null);
    }
  }, [openId, vehicles, vehiclesOn, isError]);

  useEffect(() => {
    return () => {
      popupRef.current?.close();
      popupRef.current = null;
    };
  }, []);

  return null;
}
