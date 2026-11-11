/**
 * Ein laufendes Fahrzeug aus dem SIRI-VM-Feed der STA.
 *
 * Der Schlüssel ist `DatedVehicleJourneyRef`, nicht `VehicleRef`: die
 * Fahrzeugnummer ist nur je Betreiber eindeutig und kommt im Feed doppelt vor
 * (gemessen 11.11.: BGP 8211/8212 und SASA 469 je zweimal).
 */
export interface Vehicle {
  /** `FramedVehicleJourneyRef.DatedVehicleJourneyRef` — eindeutig je Fahrt. */
  id: string;
  /** Liniennummer, wie sie im Badge steht ("313", "10A", "435.2"). */
  line: string;
  /** Fahrtziel laut Feed (`DirectionName`), in der Sprache der Meldung. */
  direction: string;
  /** Betreiberkürzel (SASA, BGP, SIMOB, RAI, PIZ, KSM, STA). */
  operator: string;
  /** Fahrzeugnummer (`VehicleRef`) — nur Anzeige, nicht als Schlüssel nutzen. */
  vehicleRef: string;
  lat: number;
  lon: number;
  /** Verspätung in Sekunden; negativ = zu früh, `null` = keine Angabe. */
  delaySec: number | null;
  /**
   * Halt aus `MonitoredCall.StopPointRef` — **unverändert** aus dem Feed.
   * Zwei Schreibweisen kommen vor (mit und ohne
   * `it:apb:ScheduledStopPoint:`-Präfix); keine wird abgeleitet oder
   * zurechtgeschnitten.
   */
  nextStopRef: string;
  /** Steht das Fahrzeug gerade an diesem Halt? */
  atStop: boolean;
  /** Stand der Meldung (ISO 8601, UTC). */
  recordedAt: string;
  /**
   * Zug statt Bus. Einzige belastbare Quelle ist der Betreiber: STA fährt die
   * Züge, alle anderen im Feed sind Busbetriebe. `ProductCategoryRef` ist bei
   * allen Einträgen "Unbekannt", die Liniennummer ist zwischen Betreibern und
   * Gattungen mehrdeutig ("1" = Bus und Seilbahn).
   */
  train: boolean;
}
