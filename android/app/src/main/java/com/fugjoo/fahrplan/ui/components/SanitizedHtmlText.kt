package com.fugjoo.fahrplan.ui.components

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.UriHandler
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.LinkInteractionListener
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration

/**
 * EFA-HTML als Compose-Text — die erlaubte Teilmenge, nie eine WebView.
 *
 * Der Server bereinigt das HTML bereits (`src/efa/sanitize.ts`), aber der
 * Client verlaesst sich nicht darauf: er kennt genau die Elemente, die er
 * darstellen kann — Absaetze (`p`, `div`, Ueberschriften), Umbruch (`br`),
 * Listen (`ul`, `ol`, `li`) und Links (`a`). Alles andere wird als Markup
 * verworfen, sein Text bleibt als reiner Text stehen. `script`, `style` und
 * `noscript` verschwinden samt Inhalt: sie sind nie Inhalt einer Meldung.
 *
 * Links werden zu [LinkAnnotation.Url] und oeffnen ueber den einen Oeffner der
 * App (`LocalUriHandler`, auf Android `ACTION_VIEW`, also der Browser). Damit
 * gibt es weder eine eingebettete Seite noch einen zweiten Weg nach draussen.
 * Nur `http`, `https` und `mailto` sind Links; `javascript:`, `data:` und
 * relative Ziele bleiben Text.
 *
 * Die Funktion ist bewusst nicht `@Composable`: der Parser ist ohne
 * Composition pruefbar, die Composable darunter setzt nur noch den Oeffner.
 */
fun sanitizeEfaHtml(
  html: String,
  linkStyles: TextLinkStyles = TextLinkStyles(),
  onOpenLink: ((String) -> Unit)? = null,
): AnnotatedString {
  val text = StringBuilder()
  val links = mutableListOf<OpenLink>()
  val openLinks = ArrayDeque<LinkStart>()
  val listKinds = ArrayDeque<String>()
  val listCounters = ArrayDeque<Int>()
  var index = 0

  fun newline() {
    while (text.isNotEmpty() && text.last() == ' ') text.setLength(text.length - 1)
    if (text.isNotEmpty() && text.last() != '\n') text.append('\n')
  }

  while (index < html.length) {
    if (html[index] != '<') {
      val next = html.indexOf('<', index).takeIf { it >= 0 } ?: html.length
      appendText(text, html.substring(index, next))
      index = next
      continue
    }
    if (html.startsWith("<!--", index)) {
      val end = html.indexOf("-->", index + 4)
      index = if (end < 0) html.length else end + 3
      continue
    }
    val close = html.indexOf('>', index)
    if (close < 0) {
      // Kein schliessendes '>': der Rest ist Text, kein Absturz.
      appendText(text, html.substring(index))
      break
    }
    val raw = html.substring(index + 1, close).trim()
    index = close + 1
    val match = TagName.find(raw) ?: continue
    val name = match.groupValues[1].lowercase()
    val closing = raw.startsWith("/")

    if (!closing && name in DroppedElements) {
      index = skipElement(html, name, index)
      continue
    }

    when (name) {
      "br" -> newline()
      "p", "div", "blockquote", "pre", "h1", "h2", "h3", "h4", "h5", "h6" -> newline()
      "ul", "ol" -> {
        newline()
        if (closing) {
          listKinds.removeLastOrNull()
          listCounters.removeLastOrNull()
        } else {
          listKinds.addLast(name)
          listCounters.addLast(0)
        }
      }
      "li" -> {
        if (closing) {
          newline()
        } else {
          newline()
          if (listKinds.lastOrNull() == "ol") {
            val number = (listCounters.removeLastOrNull() ?: 0) + 1
            listCounters.addLast(number)
            text.append("$number. ")
          } else {
            text.append(Bullet)
          }
        }
      }
      "a" -> {
        if (closing) {
          val start = openLinks.removeLastOrNull() ?: LinkStart(text.length, "")
          if (start.href.isNotEmpty() && text.length > start.index) {
            links += OpenLink(start.index, text.length, start.href)
          }
        } else {
          val href = attribute(raw, "href")?.let(::decodeEntities)?.trim().orEmpty()
          openLinks.addLast(LinkStart(text.length, href.takeIf(::isExternalLink).orEmpty()))
        }
      }
      // Unbekanntes oder nicht darstellbares Markup: Tag weg, Text bleibt.
      else -> Unit
    }
  }

  val value = text.toString().trimEnd(' ', '\n').replace(ConsecutiveNewlines, "\n")
  return buildAnnotatedString {
    append(value)
    links.forEach { link ->
      val start = link.start.coerceIn(0, value.length)
      val end = link.end.coerceIn(start, value.length)
      if (end > start) {
        addLink(
          LinkAnnotation.Url(
            url = link.href,
            styles = linkStyles,
            linkInteractionListener =
              onOpenLink?.let { open -> LinkInteractionListener { open(link.href) } },
          ),
          start,
          end,
        )
      }
    }
  }
}

/**
 * Eine Meldung als Text. Der Oeffner kommt von aussen (Test) oder ist der
 * Plattform-Oeffner (Browser) — beides derselbe Weg.
 */
@Composable
fun SanitizedHtmlText(
  html: String,
  modifier: Modifier = Modifier,
  style: TextStyle = MaterialTheme.typography.bodyMedium,
  onOpenLink: ((String) -> Unit)? = null,
) {
  val uriHandler = LocalUriHandler.current
  val platformOpen = remember(uriHandler) { { url: String -> openExternalUri(uriHandler, url) } }
  val open = onOpenLink ?: platformOpen
  val linkStyles =
    TextLinkStyles(
      style =
        SpanStyle(
          color = MaterialTheme.colorScheme.primary,
          textDecoration = TextDecoration.Underline,
        )
    )
  val annotated = remember(html, open, linkStyles) { sanitizeEfaHtml(html, linkStyles, open) }

  Text(text = annotated, modifier = modifier, style = style)
}

/**
 * Ein fehlender Browser oder Mail-Client darf keine Meldung zum Absturz
 * bringen. Der Link bleibt sichtbar, das Ziel ist auf diesem Geraet nur nicht
 * erreichbar.
 */
internal fun openExternalUri(handler: UriHandler, url: String) {
  runCatching { handler.openUri(url) }
}

private data class LinkStart(val index: Int, val href: String)

private data class OpenLink(val start: Int, val end: Int, val href: String)

private const val Bullet = "• "

private val TagName = Regex("^/?\\s*([A-Za-z][A-Za-z0-9]*)")
private val Attribute = Regex("([A-Za-z_:][-A-Za-z0-9_:.]*)\\s*=\\s*(\"([^\"]*)\"|'([^']*)'|([^\\s\"'>]+))")
private val ConsecutiveNewlines = Regex("\n{2,}")
private val Whitespace = Regex("[\\t\\r\\n ]+")
private val Entity = Regex("&(#x?[0-9A-Fa-f]+|[A-Za-z]+);")

/** Elemente, deren Inhalt nie Text einer Meldung ist. */
private val DroppedElements = setOf("script", "style", "noscript", "template")

private val AllowedSchemes = setOf("http", "https", "mailto")

private val NamedEntities =
  mapOf(
    "amp" to "&",
    "lt" to "<",
    "gt" to ">",
    "quot" to "\"",
    "apos" to "'",
    "nbsp" to " ",
    "ndash" to "–",
    "mdash" to "—",
    "hellip" to "…",
    "szlig" to "ß",
    "auml" to "ä",
    "ouml" to "ö",
    "uuml" to "ü",
    "Auml" to "Ä",
    "Ouml" to "Ö",
    "Uuml" to "Ü",
  )

/** Nur absolute Ziele mit erlaubtem Schema werden ein Link. */
private fun isExternalLink(href: String): Boolean {
  if (href.isEmpty() || href.any { it.isWhitespace() || it.isISOControl() }) return false
  val separator = href.indexOf(':')
  if (separator <= 0) return false
  return href.substring(0, separator).lowercase() in AllowedSchemes && href.length > separator + 1
}

private fun attribute(raw: String, name: String): String? {
  val match = Attribute.findAll(raw).firstOrNull { it.groupValues[1].equals(name, ignoreCase = true) }
  return match?.let { result ->
    result.groupValues[2].let { quoted ->
      when {
        quoted.startsWith("\"") -> quoted.removeSurrounding("\"")
        quoted.startsWith("'") -> quoted.removeSurrounding("'")
        else -> quoted
      }
    }
  }
}

/** Springt hinter das schliessende Tag eines verworfenen Elements. */
private fun skipElement(html: String, name: String, from: Int): Int {
  val closing = Regex("</\\s*$name\\s*>", RegexOption.IGNORE_CASE).find(html, from) ?: return html.length
  return closing.range.last + 1
}

private fun appendText(builder: StringBuilder, raw: String) {
  val decoded = decodeEntities(raw).replace(Whitespace, " ")
  val value = if (builder.isEmpty() || builder.last() == '\n') decoded.trimStart() else decoded
  builder.append(value)
}

private fun decodeEntities(raw: String): String =
  Entity.replace(raw) { match ->
    val body = match.groupValues[1]
    when {
      body.startsWith("#x", ignoreCase = true) -> body.drop(2).toIntOrNull(16)?.toCodePoint() ?: match.value
      body.startsWith("#") -> body.drop(1).toIntOrNull()?.toCodePoint() ?: match.value
      else -> NamedEntities[body] ?: NamedEntities[body.lowercase()] ?: match.value
    }
  }

private fun Int.toCodePoint(): String =
  if (Character.isValidCodePoint(this)) String(Character.toChars(this)) else ""
