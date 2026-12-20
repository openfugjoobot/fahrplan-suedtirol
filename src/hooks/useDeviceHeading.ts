"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  headingFromAbsoluteAlpha,
  headingFromOrientationEvent,
  requestCompassPermission,
  screenAngle,
} from "@/lib/compass";

/**
 * Der Sensor liefert bis ~60 Hz; zwei Kurswerte pro Sekunde reichen für die
 * Nadel und sparen Rechenzeit (der Wert dazwischen wird verworfen).
 */
const UPDATE_MS = 120;

export interface DeviceHeading {
  /** Kurs in Grad (0 = Norden), `null` solange kein Sensorwert vorliegt. */
  heading: number | null;
  /** Nutzer hat die Erlaubnis abgelehnt (iOS) — dann bleibt es beim Ersatz. */
  denied: boolean;
  /** Anfragen und zuhören. Muss aus einer Nutzergeste kommen (iOS). */
  enable: () => void;
}

/**
 * Gerätekurs aus dem Browser. `enable` wird beim Tippen auf den Kompass-Knopf
 * gerufen — die Erlaubnis-Anfrage von iOS ist nur aus einer Geste heraus
 * erlaubt. Ohne Sensor bleibt `heading` `null`; die Anzeige fällt dann auf die
 * Kartenausrichtung zurück.
 */
export function useDeviceHeading(): DeviceHeading {
  const [heading, setHeading] = useState<number | null>(null);
  const [denied, setDenied] = useState(false);
  const enabled = useRef(false);
  const lastAt = useRef(0);
  const cleanup = useRef<(() => void) | null>(null);

  const apply = useCallback((value: number | null) => {
    if (value == null) return;
    const now = Date.now();
    if (now - lastAt.current < UPDATE_MS) return;
    lastAt.current = now;
    setHeading(value);
  }, []);

  const enable = useCallback(() => {
    if (enabled.current) return;
    enabled.current = true;
    void (async () => {
      if (!(await requestCompassPermission())) {
        setDenied(true);
        return;
      }
      const onAbsolute = (event: DeviceOrientationEvent) => {
        apply(headingFromAbsoluteAlpha(event.alpha, screenAngle()));
      };
      const onRelative = (event: DeviceOrientationEvent) => {
        apply(headingFromOrientationEvent(event, screenAngle()));
      };
      window.addEventListener(
        "deviceorientationabsolute",
        onAbsolute as EventListener,
      );
      window.addEventListener(
        "deviceorientation",
        onRelative as EventListener,
      );
      cleanup.current = () => {
        window.removeEventListener(
          "deviceorientationabsolute",
          onAbsolute as EventListener,
        );
        window.removeEventListener(
          "deviceorientation",
          onRelative as EventListener,
        );
      };
    })();
  }, [apply]);

  useEffect(() => () => cleanup.current?.(), []);

  return { heading, denied, enable };
}
