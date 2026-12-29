package com.fugjoo.fahrplan.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.fugjoo.fahrplan.R

/**
 * Die Marken-Schriften des Webs als native Ressourcen. Archivo traegt die
 * Oberflaeche, Bricolage die Ueberschriften — dieselbe Aufteilung wie
 * `--font-ui` / `--font-display` in tokens.css.
 *
 * Die TTFs sind einmalig aus den WOFF2-Dateien in `public/fonts` erzeugt und
 * liegen mit ihren OFL-Lizenzen unter `res/font` bzw. `assets/licenses`.
 */
val ArchivoFamily =
  FontFamily(
    Font(R.font.archivo_regular, FontWeight.Normal),
    Font(R.font.archivo_medium, FontWeight.Medium),
    Font(R.font.archivo_semibold, FontWeight.SemiBold),
    Font(R.font.archivo_bold, FontWeight.Bold),
  )

val BricolageFamily =
  FontFamily(
    Font(R.font.bricolage_semibold, FontWeight.SemiBold),
    Font(R.font.bricolage_bold, FontWeight.Bold),
  )

/** Sperrung und Zeilenhoehe der Flaechenueberschriften aus tokens.css. */
private val DisplayTracking = (-0.02).em
private val TitleTracking = (-0.01).em

/**
 * Material-Typorollen mit den Schriftgroessen des Webs (15/13/12 px statt der
 * Material-Vorgaben). Groessere Rollen folgen demselben Verhaeltnis, damit die
 * Hierarchie erhalten bleibt, wenn die Systemschrift vergroessert wird.
 */
val FahrplanTypography =
  Typography(
    displayLarge =
      TextStyle(
        fontFamily = BricolageFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 32.sp,
        lineHeight = 38.sp,
        letterSpacing = DisplayTracking,
      ),
    displayMedium =
      TextStyle(
        fontFamily = BricolageFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 28.sp,
        lineHeight = 34.sp,
        letterSpacing = DisplayTracking,
      ),
    displaySmall =
      TextStyle(
        fontFamily = BricolageFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 24.sp,
        lineHeight = 29.sp,
        letterSpacing = DisplayTracking,
      ),
    headlineLarge =
      TextStyle(
        fontFamily = BricolageFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 24.sp,
        lineHeight = 29.sp,
        letterSpacing = DisplayTracking,
      ),
    headlineMedium =
      TextStyle(
        fontFamily = BricolageFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 22.sp,
        lineHeight = 28.sp,
        letterSpacing = DisplayTracking,
      ),
    headlineSmall =
      TextStyle(
        fontFamily = BricolageFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
        letterSpacing = DisplayTracking,
      ),
    titleLarge =
      TextStyle(
        fontFamily = ArchivoFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
        letterSpacing = TitleTracking,
      ),
    titleMedium =
      TextStyle(
        fontFamily = ArchivoFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 17.sp,
        lineHeight = 24.sp,
        letterSpacing = TitleTracking,
      ),
    titleSmall =
      TextStyle(
        fontFamily = ArchivoFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 15.sp,
        lineHeight = 20.sp,
        letterSpacing = TitleTracking,
      ),
    bodyLarge =
      TextStyle(
        fontFamily = ArchivoFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 15.sp,
        lineHeight = 20.sp,
      ),
    bodyMedium =
      TextStyle(
        fontFamily = ArchivoFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 13.sp,
        lineHeight = 18.sp,
      ),
    bodySmall =
      TextStyle(
        fontFamily = ArchivoFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 16.sp,
      ),
    labelLarge =
      TextStyle(
        fontFamily = ArchivoFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 13.sp,
        lineHeight = 18.sp,
      ),
    labelMedium =
      TextStyle(
        fontFamily = ArchivoFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
      ),
    labelSmall =
      TextStyle(
        fontFamily = ArchivoFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 11.sp,
        lineHeight = 14.sp,
      ),
  )
