package com.fugjoo.fahrplan.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

/**
 * Das Marken-Theme. Die Farben stammen aus [GeneratedColors], das
 * `scripts/generate-android-theme.mjs` aus `src/styles/tokens.css` erzeugt.
 * Hier wird nur zugeordnet, nicht gewaehlt: keine Farb-Literale, kein
 * Dynamic Color — die Marke soll nicht vom Geraet abhaengen.
 */
@Composable
fun FahrplanTheme(
  darkTheme: Boolean = isSystemInDarkTheme(),
  content: @Composable () -> Unit,
) {
  val colorScheme = if (darkTheme) DarkFahrplanColors else LightFahrplanColors
  val semanticColors = if (darkTheme) DarkFahrplanSemanticColors else LightFahrplanSemanticColors
  CompositionLocalProvider(LocalFahrplanSemanticColors provides semanticColors) {
    MaterialTheme(
      colorScheme = colorScheme,
      typography = FahrplanTypography,
      content = content,
    )
  }
}

/**
 * Farben, die keine Material-Rolle haben: Linien-Badges, Puenktlichkeit und
 * Systemleiste. Sie folgen dem Theme, weil die Linienfarben im Dunkelmodus
 * heller werden (sonst verschwindet das Zug-Navy auf dunklem Grund).
 */
@Immutable
data class FahrplanSemanticColors(
  val onLine: Color,
  val lineTrain: Color,
  val lineBus: Color,
  val lineCable: Color,
  val lineReplacement: Color,
  val lineWalk: Color,
  val lineTram: Color,
  val delay: Color,
  val delaySoft: Color,
  val onDelay: Color,
  val cancel: Color,
  val onCancel: Color,
  val ok: Color,
)

private val LightFahrplanSemanticColors =
  FahrplanSemanticColors(
    onLine = GeneratedColors.OnLine,
    lineTrain = GeneratedColors.LineTrain,
    lineBus = GeneratedColors.LineBus,
    lineCable = GeneratedColors.LineCable,
    lineReplacement = GeneratedColors.LineReplacement,
    lineWalk = GeneratedColors.LineWalk,
    lineTram = GeneratedColors.LineTram,
    delay = GeneratedColors.Delay,
    delaySoft = GeneratedColors.DelaySoft,
    onDelay = GeneratedColors.OnDelay,
    cancel = GeneratedColors.Cancel,
    onCancel = GeneratedColors.OnCancel,
    ok = GeneratedColors.Ok,
  )

private val DarkFahrplanSemanticColors =
  FahrplanSemanticColors(
    onLine = GeneratedColors.Dark.OnLine,
    lineTrain = GeneratedColors.Dark.LineTrain,
    lineBus = GeneratedColors.Dark.LineBus,
    lineCable = GeneratedColors.Dark.LineCable,
    lineReplacement = GeneratedColors.Dark.LineReplacement,
    lineWalk = GeneratedColors.Dark.LineWalk,
    lineTram = GeneratedColors.Dark.LineTram,
    delay = GeneratedColors.Dark.Delay,
    delaySoft = GeneratedColors.Dark.DelaySoft,
    onDelay = GeneratedColors.Dark.OnDelay,
    cancel = GeneratedColors.Dark.Cancel,
    onCancel = GeneratedColors.Dark.OnCancel,
    ok = GeneratedColors.Dark.Ok,
  )

val LocalFahrplanSemanticColors = staticCompositionLocalOf { LightFahrplanSemanticColors }

/**
 * Material-Rollen aus den Web-Tokens. Wo das Web keinen eigenen Token hat
 * (z. B. `errorContainer`), traegt die Rolle den naechstliegenden vorhandenen
 * Ton — lieber eine bewusste Zuordnung als eine zweite Palette.
 */
val LightFahrplanColors =
  lightColorScheme(
    primary = GeneratedColors.Brand,
    onPrimary = GeneratedColors.OnLine,
    primaryContainer = GeneratedColors.BrandSoft,
    onPrimaryContainer = GeneratedColors.BrandStrong,
    inversePrimary = GeneratedColors.BrandLight,
    // Traegt Text: --brand-strong erreicht auf --on-line 7,7:1 (hell) bzw.
    // 11,2:1 (dunkel). --brand-light ist ein Illustrations-Ton und waere hier
    // mit 2,3:1 unlesbar.
    secondary = GeneratedColors.BrandStrong,
    onSecondary = GeneratedColors.OnLine,
    secondaryContainer = GeneratedColors.BrandFaded,
    onSecondaryContainer = GeneratedColors.Ink,
    tertiary = GeneratedColors.Delay,
    onTertiary = GeneratedColors.OnDelay,
    tertiaryContainer = GeneratedColors.DelaySoft,
    onTertiaryContainer = GeneratedColors.Delay,
    error = GeneratedColors.Cancel,
    onError = GeneratedColors.OnCancel,
    errorContainer = GeneratedColors.Cancel,
    onErrorContainer = GeneratedColors.OnCancel,
    background = GeneratedColors.Canvas,
    onBackground = GeneratedColors.Ink,
    surface = GeneratedColors.Surface,
    onSurface = GeneratedColors.Ink,
    surfaceVariant = GeneratedColors.Canvas,
    onSurfaceVariant = GeneratedColors.InkMuted,
    surfaceTint = GeneratedColors.Brand,
    inverseSurface = GeneratedColors.Ink,
    inverseOnSurface = GeneratedColors.Surface,
    outline = GeneratedColors.BorderStrong,
    outlineVariant = GeneratedColors.Line,
    scrim = GeneratedColors.Scrim,
    /*
      "Fixed"-Rollen bleiben in BEIDEN Themes gleich (Material: ein heller Ton,
      der sich nicht mitschaltet). Ihre Quelle ist deshalb der Marken-Ton
      selbst, nicht der Theme-Satz — sonst waeren sie nicht fix. Fuer Tertiaer
      gibt es im Web nur EIN hellen Warnton (--delay-soft), deshalb tragen
      Fixed und FixedDim dort denselben Wert.
    */
    primaryFixed = GeneratedColors.BrandSoft,
    primaryFixedDim = GeneratedColors.BrandFaded,
    onPrimaryFixed = GeneratedColors.Ink,
    onPrimaryFixedVariant = GeneratedColors.BrandStrong,
    secondaryFixed = GeneratedColors.BrandSoft,
    secondaryFixedDim = GeneratedColors.BrandFaded,
    onSecondaryFixed = GeneratedColors.Ink,
    onSecondaryFixedVariant = GeneratedColors.BrandStrong,
    tertiaryFixed = GeneratedColors.DelaySoft,
    tertiaryFixedDim = GeneratedColors.DelaySoft,
    onTertiaryFixed = GeneratedColors.Delay,
    onTertiaryFixedVariant = GeneratedColors.Delay,
    surfaceDim = GeneratedColors.Canvas,
    surfaceBright = GeneratedColors.Surface,
    surfaceContainerLowest = GeneratedColors.Surface,
    surfaceContainerLow = GeneratedColors.Canvas,
    surfaceContainer = GeneratedColors.Canvas,
    surfaceContainerHigh = GeneratedColors.Canvas,
    surfaceContainerHighest = GeneratedColors.Line,
  )

val DarkFahrplanColors =
  darkColorScheme(
    primary = GeneratedColors.Dark.Brand,
    onPrimary = GeneratedColors.Dark.OnLine,
    primaryContainer = GeneratedColors.Dark.BrandSoft,
    onPrimaryContainer = GeneratedColors.Dark.BrandStrong,
    inversePrimary = GeneratedColors.Dark.BrandLight,
    // Wie im hellen Satz: --brand-strong als Textflaeche, nicht --brand-light.
    secondary = GeneratedColors.Dark.BrandStrong,
    onSecondary = GeneratedColors.Dark.OnLine,
    secondaryContainer = GeneratedColors.Dark.BrandFaded,
    onSecondaryContainer = GeneratedColors.Dark.Ink,
    tertiary = GeneratedColors.Dark.Delay,
    onTertiary = GeneratedColors.Dark.OnDelay,
    tertiaryContainer = GeneratedColors.Dark.DelaySoft,
    onTertiaryContainer = GeneratedColors.Dark.Delay,
    error = GeneratedColors.Dark.Cancel,
    onError = GeneratedColors.Dark.OnCancel,
    errorContainer = GeneratedColors.Dark.Cancel,
    onErrorContainer = GeneratedColors.Dark.OnCancel,
    background = GeneratedColors.Dark.Canvas,
    onBackground = GeneratedColors.Dark.Ink,
    surface = GeneratedColors.Dark.Surface,
    onSurface = GeneratedColors.Dark.Ink,
    surfaceVariant = GeneratedColors.Dark.Canvas,
    onSurfaceVariant = GeneratedColors.Dark.InkMuted,
    surfaceTint = GeneratedColors.Dark.Brand,
    inverseSurface = GeneratedColors.Dark.Ink,
    inverseOnSurface = GeneratedColors.Dark.Surface,
    outline = GeneratedColors.Dark.BorderStrong,
    outlineVariant = GeneratedColors.Dark.Line,
    scrim = GeneratedColors.Dark.Scrim,
    /*
      Fixed-Rollen sind per Definition theme-unabhaengig: derselbe helle Ton wie
      im hellen Satz, damit sie unter beiden Themes gleich aussehen. Die
      On-Farben bleiben dunkel, weil die Flaeche hell bleibt.
    */
    primaryFixed = GeneratedColors.BrandSoft,
    primaryFixedDim = GeneratedColors.BrandFaded,
    onPrimaryFixed = GeneratedColors.Ink,
    onPrimaryFixedVariant = GeneratedColors.BrandStrong,
    secondaryFixed = GeneratedColors.BrandSoft,
    secondaryFixedDim = GeneratedColors.BrandFaded,
    onSecondaryFixed = GeneratedColors.Ink,
    onSecondaryFixedVariant = GeneratedColors.BrandStrong,
    tertiaryFixed = GeneratedColors.DelaySoft,
    tertiaryFixedDim = GeneratedColors.DelaySoft,
    onTertiaryFixed = GeneratedColors.Delay,
    onTertiaryFixedVariant = GeneratedColors.Delay,
    surfaceDim = GeneratedColors.Dark.Canvas,
    surfaceBright = GeneratedColors.Dark.Surface,
    surfaceContainerLowest = GeneratedColors.Dark.Surface,
    surfaceContainerLow = GeneratedColors.Dark.Canvas,
    surfaceContainer = GeneratedColors.Dark.Canvas,
    surfaceContainerHigh = GeneratedColors.Dark.Canvas,
    surfaceContainerHighest = GeneratedColors.Dark.Line,
  )
