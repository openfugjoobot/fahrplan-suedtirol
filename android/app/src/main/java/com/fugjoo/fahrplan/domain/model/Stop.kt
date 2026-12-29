package com.fugjoo.fahrplan.domain.model

/**
 * Wie ein Treffer der Haltestellensuche entstanden ist. Die API liefert diese
 * Werte bereits normalisiert (`src/domain/stop.ts`); `location` ist der eigene
 * GPS-Standort und bekommt ueberall ein eigenes Symbol, damit er nie wie eine
 * Haltestelle aussieht.
 */
enum class StopKind(val wireValue: String) {
  STOP("stop"),
  ADDRESS("address"),
  STREET("street"),
  POI("poi"),
  LOCATION("location"),
  ;

  companion object {
    /**
     * Wert aus der API. Unbekannte und fehlende Werte gelten als Haltestelle —
     * dieselbe Regel wie im Web-Mapper (`kind` fehlt ⇒ Stop).
     */
    fun fromWire(value: String?): StopKind {
      val normalized = value?.trim()?.lowercase().orEmpty()
      return when (normalized) {
        // EFA trennt "address" und "singlehouse"; die API fasst beide zusammen.
        "address", "singlehouse" -> ADDRESS
        "street" -> STREET
        "poi" -> POI
        "location" -> LOCATION
        else -> STOP
      }
    }
  }
}

/**
 * Ein Treffer der Haltestellensuche.
 *
 * [name] ist der Anzeigename ohne Ortspraefix, [fullName] der vollstaendige Name
 * wie von EFA geliefert ("Bozen, Busbahnhof"). Gespeichert und geteilt wird
 * [fullName], weil es vier Busbahnhoefe gibt.
 */
data class Stop(
  val id: String,
  val name: String,
  val fullName: String? = null,
  val place: String? = null,
  /** WGS84 "lon,lat" — EFA liefert Dezimalgrad, nicht das Kartenraster. */
  val coords: String? = null,
  /** EFA-MOT-Liste, z. B. "0,5,6". */
  val modes: String? = null,
  val kind: StopKind = StopKind.STOP,
  /** EFA-Qualitaet; hoeher ist besser und sortiert die Vorschlagsliste. */
  val quality: Double? = null,
) {
  /**
   * Der Name, den die Oberflaeche zeigt. [fullName] ist die geteilte Form
   * ("Bozen, Busbahnhof"), weil es vier Busbahnhoefe gibt; fehlt er, bleibt
   * [name]. Keine Uebersetzung, keine Abkuerzung — der Wert kommt aus EFA.
   */
  val displayName: String
    get() = fullName?.takeIf { it.isNotBlank() } ?: name
}
