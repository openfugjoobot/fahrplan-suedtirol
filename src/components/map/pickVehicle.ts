/**
 * Welche Fahrt wurde angetippt?
 *
 * `queryRenderedFeatures` liefert für einen Fahrzeugpunkt bis zu drei Features
 * (Halo, Symbol, Label) derselben Quelle. Alle tragen dieselbe Kennung; es
 * zählt die erste brauchbare. Bewusst ohne Ableitung aus Linie oder Position —
 * der Schlüssel ist `DatedVehicleJourneyRef`.
 */
export function pickVehicleId(
  features: Array<{ id?: unknown; properties?: unknown }>,
): string | null {
  for (const feature of features) {
    if (typeof feature.id === "string" && feature.id) return feature.id;
    const props = feature.properties as { id?: unknown } | undefined;
    if (props && typeof props.id === "string" && props.id) return props.id;
  }
  return null;
}
