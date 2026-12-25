"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as ml from "maplibre-gl";

import { addVehicleImages, ensureLineLabels } from "./vehicleIcons";
import {
  VEHICLES_CLUSTER_LAYER,
  VEHICLES_CLUSTER_SOURCE,
  VEHICLES_DOT_LAYER,
  VEHICLES_SOURCE,
  ensureVehicleLayers,
  paletteFor,
  clustersToFeatures,
  vehiclesToFeatures,
} from "./vehiclesLayers";
import { clusterVehicles } from "./vehicleClusters";
import { createLatestData } from "./latestData";
import { FOLLOW_DEFAULTS, needsRecenter } from "./followVehicle";
import { flyToNative } from "./camera/apply";
import { openVehiclePopup, type VehiclePopupHandle } from "./libreVehiclePopup";
import { useBackLayer } from "@/hooks/useBackLayer";
import { pickVehicleId } from "./pickVehicle";
import { useT } from "@/i18n/provider";
import type { Vehicle } from "@/domain/vehicle";
import { resolveOpenVehicle } from "./openVehicle";
import { useVehicles } from "@/hooks/useVehicles";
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
  stopPopupOpenSeq = 0,
}: {
  map: ml.Map | null;
  vehiclesOn: boolean;
  layer: Layer;
  /**
   * Zaehler: steigt, wenn das Haltestellen-Popup aufgeht. Zwei Popups
   * gleichzeitig waren auf dem Telefon ein Stapel (gemeldet 12.11.).
   */
  stopPopupOpenSeq?: number;
}) {
  const t = useT();
  const palette = paletteFor(layer);
  const { data: vehicles = [], isError } = useVehicles(vehiclesOn);

  const popupRef = useRef<VehiclePopupHandle | null>(null);
  /** Schliessen ohne Zustandswechsel — fuer den Effekt, der "kein Popup will". */
  const closeRef = useRef<(() => void) | null>(null);
  /** Zuletzt offenes Fahrzeug — ueberlebt einen Aussetzer im Feed. */
  const lastOpenRef = useRef<Vehicle | null>(null);
  /** Wie viele Ticks in Folge das offene Fahrzeug im Feed fehlt. */
  const missingTicksRef = useRef(0);
  /** Popup wurde geschlossen (Karte angetippt) — Auswahl fallen lassen. */
  const closedByUserRef = useRef(false);
  /*
    Zuletzt gezeichnete Daten je Quelle. Beim Start kommt der erste Abruf oft
    an, bevor Quelle und Layer stehen — dann geht nichts verloren, sondern
    wird beim Aufbau nachgezogen.
  */
  /**
   * Folgen: die Karte haelt dieses Fahrzeug in der Mitte (Wunsch 12.11.).
   * Als Ref, weil die Zentrierung in Effekten laeuft; der Zustand fuer den
   * Knopf liegt daneben in `following`.
   */
  const [following, setFollowing] = useState(false);
  const followIdRef = useRef<string | null>(null);
  const singleDataRef = useRef(createLatestData<ReturnType<typeof vehiclesToFeatures>>());
  const clusterDataRef = useRef(createLatestData<ReturnType<typeof clustersToFeatures>>());
  const [openId, setOpenIdState] = useState<string | null>(null);
  /*
    Zoom der Karte als Zustand: der Cluster-Radius hängt daran. MapLibre malt
    die Punkte in WebGL, die Cluster entstehen hier — also muss ein Zoomwechsel
    neu rechnen. `zoomend` statt `moveend`, damit Schwenken nicht rechnet.
  */
  const [zoom, setZoom] = useState(13);
  useEffect(() => {
    if (!map) return;
    setZoom(map.getZoom());
    const onZoom = () => setZoom(map.getZoom());
    map.on("zoomend", onZoom);
    return () => {
      map.off("zoomend", onZoom);
    };
  }, [map]);
  // Immer der Stand des laufenden Renders — Effekte lesen keine Render-Variable,
  // die in einem Callback von aussen gesetzt wurde.
  const openIdRef = useRef(openId);
  /*
    Aktueller Datenstand fuer den Klick-Handler. Der Handler wird einmal
    gebaut (Karte), darf aber nicht auf den Stand von damals zugreifen —
    sonst zentriert er auf die Position, die der Bus beim Seitenaufbau hatte.
  */
  const vehiclesRef = useRef<Vehicle[]>([]);
  vehiclesRef.current = vehicles;
  openIdRef.current = openId;

  /*
    Zurueck-Taste: das Fahrzeug-Popup ist eine Ebene wie ein Sheet. `openId`
    ist der Zustand dahinter; das Nullsetzen laesst den bestehenden
    Popup-Effekt schliessen (siehe unten, "Kein Popup gewuenscht").
  */
  useBackLayer("karte-fahrzeug", Boolean(openId), () => setOpenIdState(null));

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
      /*
        Daten, die vor der Quelle ankamen, jetzt nachziehen. Ohne das war die
        Karte beim Start leer, obwohl der Schalter an war (gemeldet 12.11.).
      */
      /*
        Linienfelder fuer die Nummern dieses Standes. Bilder fehlen nur beim
        ersten Zeichnen einer Linie; `ensureLineLabels` prueft das selbst.
      */
      void ensureLineLabels(
        map,
        singleDataRef.current.value()?.features.map((f) => f.properties.line) ?? [],
        palette.lines.bus,
        palette.pinSurface,
      );
      singleDataRef.current.repeat(map.getSource(VEHICLES_SOURCE) as ml.GeoJSONSource | undefined);
      clusterDataRef.current.repeat(
        map.getSource(VEHICLES_CLUSTER_SOURCE) as ml.GeoJSONSource | undefined,
      );
    };
    /*
      Zwei Wege, weil der erste Aufbau zwei Zustände hat: Ist der Stil schon
      geladen, jetzt anlegen. Sonst auf `load` warten — und zusaetzlich auf
      `style.load`, das bei einem Kartentyp-Wechsel kommt.
      `style.load` allein reichte nicht: beim Erstaufbau feuert es, bevor
      diese Schicht es abonniert hat, und die Fahrzeuge blieben unsichtbar,
      obwohl der Schalter beim Start an war (gemeldet 12.11.).
    */
    if (map.isStyleLoaded()) setup();
    map.once("load", setup);
    map.on("style.load", setup);
    return () => {
      map.off("load", setup);
      map.off("style.load", setup);
    };
  }, [map, vehiclesOn, palette]);

  // --- Daten -----------------------------------------------------------------
  /*
    EINE Rechnung für Bild und Klick: `clusterVehicles` bestimmt, was als
    Einzelpunkt mit Liniennummer steht und was als Sammelpunkt mit Anzahl.
  */
  const clusters = useMemo(() => clusterVehicles(vehicles, zoom), [vehicles, zoom]);
  const features = useMemo(
    () => vehiclesToFeatures(clusters.flatMap((cluster) => (cluster.vehicle ? [cluster.vehicle] : [])), palette),
    [clusters, palette],
  );
  const clusterFeatures = useMemo(() => clustersToFeatures(clusters), [clusters]);
  useEffect(() => {
    if (!map) return;
    singleDataRef.current.push(
      map.getSource(VEHICLES_SOURCE) as ml.GeoJSONSource | undefined,
      features,
    );
    clusterDataRef.current.push(
      map.getSource(VEHICLES_CLUSTER_SOURCE) as ml.GeoJSONSource | undefined,
      clusterFeatures,
    );
    /*
      Neue Linien tauchen im Lauf des Tages auf (Busse wechseln die Fahrt).
      Ohne Bild zeichnet MapLibre den Punkt ohne Nummer — deshalb hier jede
      Runde die fehlenden Felder nachziehen, nicht nur beim Aufbau.
    */
    void ensureLineLabels(
      map,
      features.features.map((feature) => feature.properties.line),
      palette.lines.bus,
      palette.pinSurface,
    );
  }, [map, features, clusterFeatures, vehiclesOn, palette]);

  /*
    Ausschalten heisst: keine Fahrzeugpunkte mehr. Vorher blieben sie stehen —
    der Schalter leerte nur die Quelle beim naechsten Tick nicht mehr, und
    MapLibre zeichnete den letzten Stand weiter (gemeldet 12.11.). Hier wird
    die Quelle sofort geleert, unabhaengig vom naechsten Datenabruf.
  */
  useEffect(() => {
    if (!map || vehiclesOn) return;
    const empty = { type: "FeatureCollection" as const, features: [] };
    // Ueber `apply`: sonst zoege der naechste Aufbau (Stilwechsel) den alten
    // Stand wieder nach.
    singleDataRef.current.push(map.getSource(VEHICLES_SOURCE) as ml.GeoJSONSource | undefined, empty);
    clusterDataRef.current.push(
      map.getSource(VEHICLES_CLUSTER_SOURCE) as ml.GeoJSONSource | undefined,
      empty,
    );
  }, [map, vehiclesOn]);

  // --- Klick ------------------------------------------------------------------
  /*
    EIN Kartenklick entscheidet beides: Fahrzeug getroffen -> Popup auf dieses
    Fahrzeug, sonst Popup zu.

    Vorher liefen MapLibres Layer-Klick und ein eigener Kartenklick parallel,
    und MapLibre schloss offene Popups bei jedem Kartenklick von sich aus. Beim
    Wechsel auf ein anderes Fahrzeug raeumte es das Popup ab, bevor die Auswahl
    nachkam — danach war die Auswahl gesetzt, aber kein Popup da, und derselbe
    oder ein anderer Tipp oeffnete nie wieder eines (gemeldet 12.11.). Jetzt
    schliesst nur noch dieser Handler (`closeOnClick: false` in der Huelle).
  */
  useEffect(() => {
    if (!map || !vehiclesOn) return;

    const layerForHit = [VEHICLES_CLUSTER_LAYER, VEHICLES_DOT_LAYER];
    const onMove = (event: ml.MapMouseEvent) => {
      if (!map.getLayer(VEHICLES_DOT_LAYER)) return;
      const box: [ml.PointLike, ml.PointLike] = [
        [event.point.x - 10, event.point.y - 10],
        [event.point.x + 10, event.point.y + 10],
      ];
      const over = map.queryRenderedFeatures(box, {
        layers: layerForHit.filter((id) => map.getLayer(id)),
      });
      map.getCanvas().style.cursor = over.length > 0 ? "pointer" : "";
    };

    const onClick = (event: ml.MapMouseEvent) => {
      if (!map.getLayer(VEHICLES_DOT_LAYER)) return;
      // Etwas großzügiger als der sichtbare Punkt: ein Finger trifft sonst
      // keine 16 px.
      /*
        Nur der Punkt-Layer. Der Halo darunter ist 22 px breit und faengt damit
        Klicks abseits des sichtbaren Symbols; ein Tipp neben einen Bus traf
        dann "Halo von irgendeinem", und Treffer ohne Fahrzeug-Kennung kamen
        als "leere Karte" an (gemessen 12.11.).
      */
      // Sammelpunkt zuerst: er liegt über den Einzelpunkten und ist größer.
      const clusterHit = map.queryRenderedFeatures(
        [[event.point.x - 16, event.point.y - 16], [event.point.x + 16, event.point.y + 16]],
        { layers: [VEHICLES_CLUSTER_LAYER] },
      );
      if (clusterHit.length > 0) {
        const props = clusterHit[0]?.properties as { count?: unknown } | undefined;
        const count = Number(props?.count);
        /*
          Tipp auf einen Sammelpunkt zoomt hinein, bis die Fahrzeuge
          auseinanderfallen — wie bei den Haltestellen-Clustern. Zielzoom nach
          Anzahl gestaffelt, damit man mit einem Tipp beim Einzelpunkt landet.
        */
        const target = Math.min(
          Number.isFinite(count)
            ? count > 8 ? zoom + 1 : count > 3 ? zoom + 2 : zoom + 3
            : zoom + 2,
          map.getMaxZoom(),
        );
        /*
          Ueber denselben Controller wie jeder andere Fokus (auf der Karte als
          `map.centerOn`): eine Bewegung, stabile Raender, kein Konflikt mit
          einer laufenden Fahrt.
        */
        const centerOn = (
          map as unknown as {
            centerOn?: (target: { lat: number; lon: number; zoom?: number }) => void;
          }
        ).centerOn;
        if (centerOn) {
          centerOn({ lat: event.lngLat.lat, lon: event.lngLat.lng, zoom: target });
        } else {
          // Dieselbe Fahrt wie ueberall (MapLibres Vorgaben), nicht `easeTo`.
          flyToNative(map, [event.lngLat.lng, event.lngLat.lat], target);
        }
        lastOpenRef.current = null;
        setOpenIdState(null);
        return;
      }
      // Etwas großzügiger als der sichtbare Punkt: ein Finger trifft sonst
      // keine 16 px.
      const hit = map.queryRenderedFeatures([[event.point.x - 14, event.point.y - 14], [event.point.x + 14, event.point.y + 14]], {
        layers: [VEHICLES_DOT_LAYER],
      });
      const id = pickVehicleId(hit as Array<{ id?: unknown; properties?: unknown }>);
      lastOpenRef.current = null;
      if (id) {
        /*
          Ein Fahrzeug: ins Bild ruecken und dessen Popup zeigen. Zentriert
          wird wie beim Antippen einer Haltestelle — Suchspalte links, Blatt
          unten (Wunsch 12.11.). `centerOn` haengt an der Karte (siehe
          `MapView.maplibre`), damit die Rechnung nur an einer Stelle steht.
        */
        const treffer = vehiclesRef.current.find((v: Vehicle) => v.id === id);
        const zentrieren = (map as unknown as { centerOn?: (t: { lat: number; lon: number }) => void }).centerOn;
        if (treffer && zentrieren) zentrieren({ lat: treffer.lat, lon: treffer.lon });
        setOpenIdState(id);
        return;
      }
      /*
        Freie Karte: Schliessen, sonst nichts. Und zwar NUR, wenn ein
        Fahrzeug-Popup offen ist — sonst schluckte dieser Klick den naechsten
        Schritt der Karte (Karte verschieben, Suchpunkt setzen). Vorher blieb
        das Popup hier stehen; es liess sich danach nicht mehr schliessen
        (gemeldet 12.11.).
      */
      if (openIdRef.current) {
        closeRef.current?.();
        closeRef.current = null;
        lastOpenRef.current = null;
        setOpenIdState(null);
      }
    };

    map.on("mousemove", onMove);
    map.on("click", onClick);
    return () => {
      map.off("mousemove", onMove);
      map.off("click", onClick);
      map.getCanvas().style.cursor = "";
    };
  }, [map, vehiclesOn, zoom]);

  // --- Popup: mitwandern ------------------------------------------------------
  /*
    Welches Fahrzeug traegt das Popup? Die Regel steht in `openVehicle.ts`
    (getestet): ein einzelner Aussetzer im Feed laesst das Popup stehen, erst
    drei Ticks ohne die Fahrt schliessen es. Vorher schloss schon ein
    Aussetzer das Popup und leerte die Referenz — danach oeffnete kein Klick
    mehr eines (gemeldet 12.11.).
  */
  const { vehicle: openVehicle, forget } = resolveOpenVehicle(
    openId,
    vehicles,
    lastOpenRef.current,
    missingTicksRef.current,
  );
  if (openVehicle) lastOpenRef.current = openVehicle;


  // Tick ohne diese Fahrt mitzaehlen (Grenze siehe `openVehicle.ts`).
  useEffect(() => {
    if (!openId || isError) return;
    if (vehicles.some((v) => v.id === openId)) missingTicksRef.current = 0;
    else missingTicksRef.current += 1;
  }, [openId, vehicles, isError]);

  useEffect(() => {
    if (!map) return;
    // Nur das Fahrzeug, das `openId` WIRKLICH benennt. Ein veralteter Wert
    // (`openVehicle` haengt noch am vorigen Tipp) darf kein Popup bauen, das
    // niemand will — und keines schliessen, das gerade aufgehen soll.
    if (openIdRef.current !== openVehicle?.id) return;
    /*
      Kein Popup gewuenscht: das offene schliessen — ueber die Referenz, die
      `onClose` NICHT zuruecksetzt (sonst liefe der Effekt wieder in den
      Aufbau-Zweig und baut nach dem Schliessen ein neues: gemessen 12.11.).
    */
    if (!openIdRef.current) {
      closeRef.current?.();
      closeRef.current = null;
      return;
    }
    if (!openVehicle) return;
    if (!popupRef.current) {
      const handle = openVehiclePopup(map, openVehicle, {
        label: t,
        following: followIdRef.current === openVehicle.id,
        onToggleFollow: () => {
          const jetztFolgen = followIdRef.current !== openVehicle.id;
          followIdRef.current = jetztFolgen ? openVehicle.id : null;
          setFollowing(jetztFolgen);
        },
      });
      /*
        Schliesst der Nutzer das Popup (Klick auf die freie Karte schliesst es
        ueber MapLibre), MUSS die Auswahl mit weg. Sonst bleibt `openId`
        stehen, `openVehicle` findet das Fahrzeug weiter — und der naechste
        Tipp auf dasselbe Fahrzeug oeffnet nie wieder ein Popup, weil der
        Effekt glaubt, es sei schon offenes (gemeldet 12.11.).
      */
      handle.onClose(() => {
        if (popupRef.current !== handle) return;
        popupRef.current = null;
        closeRef.current = null;
        lastOpenRef.current = null;
        // Kein Fahrzeug mehr im Blick: Folgen endet mit dem Popup.
        followIdRef.current = null;
        setFollowing(false);
        // Nicht `setOpenId(null)`: aendert nur den Zustand, nicht das lokale
        // `openId` dieses Render-Durchlaufs — der Effekt liefe erneut und
        // oeffnete ein Popup, das der Nutzer gerade geschlossen hat.
        // `MapView`-Klicks kommen nur nach echten Gesten, darum genuegt es, die
        // Wahl als "nicht mehr offen" zu verbuchen.
        closedByUserRef.current = true;
      });
      popupRef.current = handle;
      closeRef.current = handle.close;
      handle.setFollowing(followIdRef.current === openVehicle.id);
    } else {
      popupRef.current.update(openVehicle);
    }
  }, [map, openVehicle, t, openId]);

  /*
    Folgen: das Fahrzeug in der Mitte halten — aber nicht bei jedem Tick neu
    setzen, sonst springt das Bild im 5-s-Takt (Wunsch 12.11.: folgen heißt
    „immer im Bildschirm zentriert"). Nachgezogen wird erst, wenn der Bus aus
    einem Toleranzkreis laeuft.
  */
  useEffect(() => {
    if (!map || !following) return;
    /* Keine laufende Fahrt unterbrechen (z. B. der Flug zum Fahrzeug-Popup). */
    if (typeof map.isMoving === "function" && map.isMoving()) return;
    const verfolgt = vehicles.find((v) => v.id === followIdRef.current);
    if (!verfolgt) return;
    const bild = map.project([verfolgt.lon, verfolgt.lat]);
    const mitte = { x: map.getCanvas().clientWidth / 2, y: map.getCanvas().clientHeight / 2 };
    if (!needsRecenter(bild.x - mitte.x, bild.y - mitte.y, FOLLOW_DEFAULTS.tolerancePx)) return;
    // Zentrieren ohne Zoom — als Fahrt mit MapLibres Vorgaben (wie der Standort-Knopf).
    flyToNative(map, [verfolgt.lon, verfolgt.lat]);
  }, [map, vehicles, following]);

  /*
    Wer die Karte schiebt, will woanders hinsehen: Folgen endet mit der Geste.
    Nur bei Bewegung (`dragstart`), nicht beim Zoom — dabei bleibt das Ziel.
  */
  useEffect(() => {
    if (!map || !following) return;
    const stop = () => {
      followIdRef.current = null;
      setFollowing(false);
    };
    map.on("dragstart", stop);
    return () => {
      map.off("dragstart", stop);
    };
  }, [map, following]);

  // Folgen an/aus auch im Knopf nachziehen, ohne das Popup neu zu bauen.
  useEffect(() => {
    popupRef.current?.setFollowing(following);
  }, [following]);

  // Schalter aus: auch das Fahrzeug-Popup darf nicht stehen bleiben.
  useEffect(() => {
    if (vehiclesOn) return;
    lastOpenRef.current = null;
    closeRef.current?.();
    closeRef.current = null;
    setOpenIdState(null);
  }, [vehiclesOn]);

  /*
    Haltestelle angetippt: deren Popup gewinnt, das Fahrzeug-Popup geht zu.
    Ueber den Zaehler, weil das Oeffnen in einer anderen Komponente passiert
    und ein blosses `true` beim zweiten Tipp nicht mehr wechseln wuerde.
  */
  useEffect(() => {
    if (!stopPopupOpenSeq) return;
    lastOpenRef.current = null;
    closeRef.current?.();
    closeRef.current = null;
    setOpenIdState(null);
  }, [stopPopupOpenSeq]);

  // Fahrt dauerhaft weg (drei Ticks): Auswahl fallen lassen und Popup zu.
  useEffect(() => {
    if (!forget || !openId) return;
    lastOpenRef.current = null;
    setOpenIdState(null);
  }, [forget, openId]);

  /*
    Nach dem Schliessen durch den Nutzer: Auswahl loeschen. Als Effect, nicht
    im Popup-Rueckruf — dort wuerde `setOpenId` den laufenden Effekt nicht
    aktualisieren und das Popup sofort wieder aufgehen.
  */
  /*
    Nach dem Schliessen durch den Nutzer die Auswahl loeschen. `setOpenId(null)`
    direkt im Popup-Rueckruf erreichte den laufenden Effekt nicht (er behielt
    `openId` und oeffnete das Popup sofort wieder) — dieser Effekt laeuft im
    naechsten Render und sieht dann die neue Render-Variable.
  */
  useEffect(() => {
    if (!closedByUserRef.current) return;
    closedByUserRef.current = false;
    setOpenIdState(null);
  }, [openId]);

  useEffect(() => {
    return () => {
      lastOpenRef.current = null;
      popupRef.current?.close();
      popupRef.current = null;
    };
  }, []);

  return null;
}
