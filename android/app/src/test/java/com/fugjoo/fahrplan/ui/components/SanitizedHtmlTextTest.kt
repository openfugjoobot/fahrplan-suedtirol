package com.fugjoo.fahrplan.ui.components

import androidx.compose.ui.platform.UriHandler
import androidx.compose.ui.text.LinkAnnotation
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Der eine Weg von EFA-HTML zu Compose-Text.
 *
 * Die Server-Sanitization (`src/efa/sanitize.ts`) laesst Absaetze, Listen,
 * Umbruche und Links durch. Der Client baut daraus einen `AnnotatedString` —
 * ausdruecklich **keine** WebView. Geprueft wird genau die erlaubte Teilmenge,
 * das Entfernen von Script/Style und die Link-Regel (nur http, https, mailto,
 * Ziel ueber den Listener und damit den Android-Browser).
 */
class SanitizedHtmlTextTest {

  @Test
  fun paragraphsBecomeTheirOwnLines() {
    val text = sanitizeEfaHtml("<p>Erster Absatz</p><p>Zweiter Absatz</p>").text

    assertEquals("Erster Absatz\nZweiter Absatz", text)
  }

  @Test
  fun lineBreaksBecomeNewlines() {
    val text = sanitizeEfaHtml("Zeile eins<br>Zeile zwei<br/>Zeile drei").text

    assertEquals("Zeile eins\nZeile zwei\nZeile drei", text)
  }

  @Test
  fun listsBecomeBulletLines() {
    val text = sanitizeEfaHtml("<ul><li>Bus 1</li><li>Bus 2</li></ul>").text

    assertEquals("• Bus 1\n• Bus 2", text)
  }

  @Test
  fun orderedListsKeepTheirNumbers() {
    val text = sanitizeEfaHtml("<ol><li>erstens</li><li>zweitens</li></ol>").text

    assertEquals("1. erstens\n2. zweitens", text)
  }

  @Test
  fun linksCarryTheirUrlAndRouteThroughTheListener() {
    var opened: String? = null

    val annotated =
      sanitizeEfaHtml(
        "<p>Hinweis: <a href=\"https://example.com/fahrplan?a=1&amp;b=2\">Fahrplan</a></p>"
      ) { opened = it }

    assertEquals("Hinweis: Fahrplan", annotated.text)
    val link = annotated.singleLink()
    assertEquals("https://example.com/fahrplan?a=1&b=2", link.url)

    // Der Klick geht nicht an eine eingebettete Seite, sondern an den einen
    // Oeffner, den die App setzt (auf Android: ACTION_VIEW, also der Browser).
    link.linkInteractionListener?.onClick(link)
    assertEquals("https://example.com/fahrplan?a=1&b=2", opened)
  }

  @Test
  fun scriptsAndStylesAreNeverContent() {
    val annotated =
      sanitizeEfaHtml(
        "<p>Hallo</p><script>alert(1)</script><style>p{color:red}</style><p>Welt</p>"
      )

    assertEquals("Hallo\nWelt", annotated.text)
    assertFalse(annotated.text.contains("alert"))
    assertFalse(annotated.text.contains("color"))
    assertTrue(annotated.linkAnnotations().isEmpty())
  }

  @Test
  fun dangerousSchemesAreTextButNotLinks() {
    val annotated = sanitizeEfaHtml("<a href=\"javascript:alert(1)\">Klick</a>")

    assertEquals("Klick", annotated.text)
    assertTrue(annotated.linkAnnotations().isEmpty())
  }

  @Test
  fun mailtoIsAllowed() {
    val annotated = sanitizeEfaHtml("<a href=\"mailto:info@example.com\">Mail</a>")

    assertEquals("mailto:info@example.com", annotated.singleLink().url)
  }

  @Test
  fun unknownMarkupKeepsItsTextWithoutActiveContent() {
    val annotated =
      sanitizeEfaHtml("<h2>Titel</h2><table><tr><td>Zelle</td></tr></table><iframe src=\"x\"></iframe>")

    assertTrue(annotated.text.contains("Titel"))
    assertTrue(annotated.text.contains("Zelle"))
    assertTrue(annotated.linkAnnotations().isEmpty())
  }

  @Test
  fun entitiesAreDecoded() {
    val text = sanitizeEfaHtml("<p>A &amp; B &lt; C &gt; D &quot;E&quot; &#39;F&#39; &#220;ber</p>").text

    assertEquals("A & B < C > D \"E\" 'F' Über", text)
  }

  @Test
  fun unclosedTagsDoNotCrash() {
    val text = sanitizeEfaHtml("<p>Hallo <b>Welt").text

    assertEquals("Hallo Welt", text)
  }

  @Test
  fun aLinkWithoutTextHasNoAnnotation() {
    val annotated = sanitizeEfaHtml("<a href=\"https://example.com\"></a>Rest")

    assertEquals("Rest", annotated.text)
    assertNull(annotated.singleLinkOrNull())
  }

  @Test
  fun missingExternalAppDoesNotCrash() {
    var called: String? = null
    val handler =
      object : UriHandler {
        override fun openUri(uri: String) {
          called = uri
          throw IllegalStateException("kein Browser oder Mail-Client")
        }
      }

    openExternalUri(handler, "mailto:info@example.com")

    assertEquals("mailto:info@example.com", called)
  }

  private fun androidx.compose.ui.text.AnnotatedString.linkAnnotations() =
    getLinkAnnotations(0, length)

  private fun androidx.compose.ui.text.AnnotatedString.singleLink(): LinkAnnotation.Url =
    singleLinkOrNull() ?: error("Kein Link im Text: '$text'")

  private fun androidx.compose.ui.text.AnnotatedString.singleLinkOrNull(): LinkAnnotation.Url? {
    val links = linkAnnotations()
    if (links.isEmpty()) return null
    assertEquals("Genau ein Link erwartet: $links", 1, links.size)
    return links.first().item as? LinkAnnotation.Url
  }
}
