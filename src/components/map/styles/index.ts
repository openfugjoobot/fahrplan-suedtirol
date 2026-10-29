import type { StyleSpecification } from "maplibre-gl";

import { satelliteStyle, vectorStyle, type MapLang } from "./build";
import type { StyleId } from "./theme";

import type { Layer } from "@/components/map/mapLayer";

/**
 * Zuordnung der bisherigen `Layer`-Werte zu den neuen Style-Buildern.
 *
 * Die Namen bleiben gleich, damit `AppShell` und die gespeicherte
 * Layer-Wahl der Bestandsnutzer weiter funktionieren — der Wechsel findet
 * unterhalb dieser Grenze statt.
 *
 * `lang` ist die Sprache der Kartenbeschriftung. Sie kommt aus derselben
 * Locale wie die Oberfläche (de/it/en), damit Kartennamen und UI nicht
 * auseinanderlaufen.
 */
export function styleFor(id: Layer, lang: MapLang = "de"): StyleSpecification {
  if (id === "satellite") return satelliteStyle(lang);
  return vectorStyle({ name: id, lang });
}

export type { MapLang, StyleId };
