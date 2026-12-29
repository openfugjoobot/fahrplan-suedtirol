package com.fugjoo.fahrplan.ui.components

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.fugjoo.fahrplan.R
import com.fugjoo.fahrplan.domain.model.Leg
import com.fugjoo.fahrplan.ui.theme.LocalFahrplanSemanticColors

/**
 * Die Gattung einer Linie — ausschliesslich aus EFA-Codes, nie aus dem
 * Produktnamen. `6` ist bei der STA Regionalbus und darf kein Zug werden;
 * `17` ist der Ersatzbus (Schienenersatzverkehr).
 */
enum class LineKind { TRAIN, BUS, CABLEWAY, REPLACEMENT, WALK }

private const val ReplacementCode = "17"

/**
 * Ein Linien-Badge: eigene Flaeche mit der generierten Linienfarbe, nicht
 * Materials `Badge` (das ist ein Zaehler an einem Icon).
 *
 * [LineBadge] ist die Stelle, an der EFA-Codes zu Gattung, Farbe und
 * Beschriftung werden. Liste, Detail und spaetere Ansichten benutzen dieselbe,
 * damit „R 16135“ ueberall gleich aussieht.
 */
@Composable
fun LineBadge(leg: Leg, modifier: Modifier = Modifier) {
  LineBadge(
    line = leg.line,
    product = leg.product,
    symbol = leg.symbol,
    code = leg.code,
    modeType = leg.modeType,
    mot = leg.mot,
    durationMin = leg.durationMin,
    modifier = modifier,
  )
}

@Composable
fun LineBadge(
  line: String,
  product: String,
  modifier: Modifier = Modifier,
  symbol: String? = null,
  code: String? = null,
  modeType: String? = null,
  mot: String? = null,
  durationMin: Int? = null,
) {
  val kind = lineKind(code = code, modeType = modeType, mot = mot)
  val colors = LocalFahrplanSemanticColors.current
  val tint =
    when (kind) {
      LineKind.TRAIN -> colors.lineTrain
      LineKind.BUS -> colors.lineBus
      LineKind.CABLEWAY -> colors.lineCable
      LineKind.REPLACEMENT -> colors.lineReplacement
      LineKind.WALK -> colors.lineWalk
    }

  val visible = labelFor(kind, line, product, symbol, durationMin)
  val spoken = spokenFor(kind, line, durationMin)

  Surface(
    // Ein Badge mit eigenem Vorlesetext sagt genau diesen: der sichtbare Wert
    // („9′“, „–“) ist dann reine Darstellung und wird nicht zusaetzlich gelesen.
    // Linien-Badges ohne Beschreibung lesen ihren sichtbaren Text.
    modifier =
      modifier.testTag("leg_badge").then(
        if (spoken != null) Modifier.clearAndSetSemantics { contentDescription = spoken } else Modifier
      ),
    shape = RoundedCornerShape(6.dp),
    color = tint,
    // Schrift auf farbiger Flaeche: --on-line, in beiden Themes definiert.
    contentColor = colors.onLine,
  ) {
    Box(
      modifier =
        Modifier.defaultMinSize(minWidth = 34.dp, minHeight = 24.dp).padding(horizontal = 6.dp),
      contentAlignment = Alignment.Center,
    ) {
      Text(
        text = visible,
        style = MaterialTheme.typography.labelMedium,
        fontWeight = FontWeight.Bold,
        maxLines = 1,
        softWrap = false,
      )
    }
  }
}

/** Fusswege tragen ihre Dauer, Zuege ihre Gattung vor der Nummer. */
private fun labelFor(
  kind: LineKind,
  line: String,
  product: String,
  symbol: String?,
  durationMin: Int?,
): String =
  when (kind) {
    LineKind.WALK -> durationMin?.let { "$it′" } ?: "–"
    else -> {
      val number = shortLine(line)
      val prefix = if (kind == LineKind.TRAIN) trainPrefix(symbol, product) else null
      when {
        number.isNotEmpty() && prefix != null -> "$prefix $number"
        number.isNotEmpty() -> number
        prefix != null -> prefix
        // Leere Kennung: sichtbar ein Strich, vorgelesen „unbekannte Linie“.
        else -> "–"
      }
    }
  }

@Composable
private fun spokenFor(kind: LineKind, line: String, durationMin: Int?): String? =
  when {
    kind == LineKind.WALK && durationMin != null ->
      pluralStringResource(R.plurals.detail_walk, durationMin, durationMin)
    kind == LineKind.WALK -> stringResource(R.string.map_walk)
    line.isBlank() -> stringResource(R.string.map_unknown_line)
    else -> null
  }

/**
 * Wie eine Etappe in einem Satz heisst: Fusswege mit Dauer, sonst die
 * Linienbezeichnung. Eine Stelle fuer Badge und vorgelesene Verbindungszeile.
 */
@Composable
internal fun legSpokenLabel(leg: Leg): String {
  val kind = lineKind(code = leg.code, modeType = leg.modeType, mot = leg.mot)
  return spokenFor(kind, leg.line, leg.durationMin)
    ?: labelFor(kind, leg.line, leg.product, leg.symbol, leg.durationMin)
}

/** Gattung aus EFA-Codes: Ersatzbus vor `mode.type`, dann `motType`. */
internal fun lineKind(code: String?, modeType: String?, mot: String?): LineKind {
  if (code?.trim() == ReplacementCode) return LineKind.REPLACEMENT
  fromModeType(modeType)?.let { return it }
  return fromMot(mot)
}

private fun fromModeType(raw: String?): LineKind? {
  val code = raw?.trim()?.toIntOrNull() ?: return null
  return when (code) {
    // Die Web-Regel (`motKind.ts`) behandelt den ganzen Bereich 90..99 als
    // Fussweg; 100 ist der Weg zur Haltestelle.
    in 90..100 -> LineKind.WALK
    0, 1, 2, 6 -> LineKind.TRAIN
    8, 11, 12 -> LineKind.CABLEWAY
    3, 5, 7 -> LineKind.BUS
    else -> null
  }
}

private fun fromMot(raw: String?): LineKind {
  val codes = raw.orEmpty().split(",").mapNotNull { it.trim().toIntOrNull() }
  if (codes.isEmpty()) return LineKind.BUS
  // 17 allein ist der Ersatzbus; neben Bus-Codes bleibt die Haltestelle ein Bus.
  if (codes.size == 1 && codes[0] == 17) return LineKind.REPLACEMENT
  if (codes.any { it in 0..2 || it in 50..59 }) return LineKind.TRAIN
  if (codes.any { it == 8 || it == 11 || it == 12 }) return LineKind.CABLEWAY
  if (codes.any { it in 90..99 }) return LineKind.WALK
  return LineKind.BUS
}

/**
 * EFA nennt Fernzuege „R 17149 Treno regionale“; gezeigt wird die Nummer.
 * Der Punkt in „135.1“ gehoert zur Linie und bleibt stehen.
 */
internal fun shortLine(line: String): String {
  val trimmed = line.trim()
  val match = ShortLine.find(trimmed)
  return match?.value?.trim().orEmpty().ifEmpty { trimmed }
}

private val ShortLine = Regex("^[A-Z]{0,3}\\s?\\d+(?:\\.\\d+)*[A-Z]?")

/**
 * Gattung vor der Zugnummer („R 16135“). Eine reine Zahl in `symbol` ist EFAs
 * Liniennummer (Vinschgaubahn `symbol: "250"`) und darf nicht davor stehen;
 * dann entscheidet der Produktname.
 */
internal fun trainPrefix(symbol: String?, product: String): String? {
  val raw = symbol?.trim()?.uppercase().orEmpty()
  if (raw.isEmpty()) return trainFromProduct(product)
  if (raw.all { it.isDigit() }) return trainFromProduct(product)
  val known =
    mapOf(
      "REG" to "R",
      "REGIO" to "R",
      "RE" to "RE",
      "RB" to "RB",
      "IC" to "IC",
      "EC" to "EC",
      "RJ" to "RJ",
      "S" to "S",
      "SB" to "S",
    )
  return known[raw] ?: raw.take(3)
}

private fun trainFromProduct(product: String): String? {
  val name = product.lowercase()
  return when {
    "regionalzug" in name -> "R"
    "regional" in name -> "R"
    "intercity" in name -> "IC"
    "eurocity" in name -> "EC"
    "s-bahn" in name -> "S"
    else -> null
  }
}
