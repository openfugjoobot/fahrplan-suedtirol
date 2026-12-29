package com.fugjoo.fahrplan.feature.detail

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.UriHandler
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.text.LinkAnnotation
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.fugjoo.fahrplan.domain.model.Connection
import com.fugjoo.fahrplan.domain.model.Leg
import com.fugjoo.fahrplan.domain.model.Notice
import com.fugjoo.fahrplan.domain.model.Punctuality
import com.fugjoo.fahrplan.domain.model.StopPoint
import com.fugjoo.fahrplan.domain.model.TripStop
import com.fugjoo.fahrplan.ui.theme.FahrplanTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/**
 * Die Verbindungsdetails.
 *
 * Der Vertrag des Details ist die vollstaendige Fahrt: Etappen, Zwischenhalte,
 * Steige, Meldungen und Ausfaelle. Bewusst **nicht** enthalten sind Tarif,
 * Fahrtbegleiter und irgendein Knopf — das Detail ist eine Anzeige, keine
 * zweite Bedienflaeche. Nur der Zurueck-Pfeil auf kompakter Breite ist eine
 * Aktion; auf erweiterter Breite steht die Liste daneben, dann gibt es ihn
 * nicht.
 *
 * Robolectric, weil echte Ressourcen (drei Sprachen, Markenschrift) und das
 * Theme gebraucht werden; das Manifest der Debug-Variante liefert die
 * Test-Activity.
 */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-420dpi")
class ConnectionDetailTest {

  @get:Rule val rule = createComposeRule()

  // --- Etappen und Halte ---------------------------------------------------

  @Test
  fun everyLegIsShownWithItsBadgeAndDestination() {
    render(connection())

    rule.onAllNodesWithTag("detail_leg").assertCountEquals(2)
    rule.onNodeWithText("Regionalzug").assertIsDisplayed()
    rule.onNodeWithText("Direction Meran").assertIsDisplayed()
    rule.onNodeWithText("R 16135").assertIsDisplayed()
  }

  @Test
  fun intermediateStopsAndPlatformsAreShown() {
    render(connection())

    rule.onNodeWithTag("detail_stops").assertIsDisplayed()
    rule.onNodeWithText("Terlan, Bahnhof Terlan - Andrian").assertIsDisplayed()
    rule.onNodeWithText("11:53").assertIsDisplayed()
    // Steig des Zwischenhalts und der Etappenenden, aus EFA (kein Raten).
    rule.onNodeWithText("Platform 1A").assertIsDisplayed()
    rule.onAllNodesWithText("Platform 2").onFirst().assertIsDisplayed()
  }

  @Test
  fun noticesAreShownAsPlainTextWithoutActiveMarkup() {
    render(connection())

    rule.onAllNodesWithTag("detail_notice").assertCountEquals(2)
    rule.onNodeWithText("Baustelle").assertIsDisplayed()
    rule.onNodeWithText("Gleis gesperrt").assertIsDisplayed()
    // Script-Inhalt wird nie Teil des Textes.
    rule.onAllNodesWithText("alert(1)").assertCountEquals(0)
  }

  @Test
  fun aCancelledLegSaysSo() {
    render(connection(cancelledArrival = true))

    rule.onNodeWithTag("detail_cancelled").assertIsDisplayed()
    rule.onNodeWithText("Cancelled").assertIsDisplayed()
  }

  // --- Keine Tarif- oder Begleiterflaeche ----------------------------------

  @Test
  fun thereIsNoFareOrCompanionAction() {
    render(connection())

    rule.onAllNodesWithText("Fare").assertCountEquals(0)
    rule.onAllNodesWithText("Ticket").assertCountEquals(0)
    rule.onAllNodesWithText("Companion").assertCountEquals(0)
    rule.onAllNodesWithText("Begleiter").assertCountEquals(0)
    rule.onAllNodesWithText("Fahrtbegleiter").assertCountEquals(0)
  }

  @Test
  fun compactDetailHasExactlyTheBackAction() {
    render(connection())

    rule.onNodeWithTag("detail_back").assertIsDisplayed()
    // Ein Klickziel: Zurueck. Kein Tarif, kein Begleiter, keine Knoepfe.
    rule.onAllNodes(hasClickAction()).assertCountEquals(1)
  }

  @Test
  fun expandedDetailHasNoBackActionAtAll() {
    render(connection(), onBack = null)

    rule.onAllNodesWithTag("detail_back").assertCountEquals(0)
    rule.onAllNodes(hasClickAction()).assertCountEquals(0)
  }

  @Test
  fun theBackArrowCallsBack() {
    var backs = 0
    render(connection(), onBack = { backs += 1 })

    rule.onNodeWithTag("detail_back").performClick()

    assertEquals(1, backs)
  }

  // --- Externe Links -------------------------------------------------------

  @Test
  fun aNoticeLinkOpensThroughThePlatformUriHandler() {
    val opened = mutableListOf<String>()
    val handler =
      object : UriHandler {
        override fun openUri(uri: String) {
          opened += uri
        }
      }

    rule.setContent {
      CompositionLocalProvider(LocalUriHandler provides handler) {
        FahrplanTheme(darkTheme = false) {
          ConnectionDetail(
            connection = connection(noticeLink = "https://example.com/meldung"),
            onBack = null,
          )
        }
      }
    }

    val node =
      rule.onNodeWithTag("detail_notice_html", useUnmergedTree = true).fetchSemanticsNode()
    val text = node.config[SemanticsProperties.Text].first()
    val link = text.getLinkAnnotations(0, text.length).first().item as LinkAnnotation.Url

    assertEquals("https://example.com/meldung", link.url)
    // Der Listener ist der einzige Weg nach draussen: `LocalUriHandler` oeffnet
    // auf Android ACTION_VIEW, also den Browser — keine eingebettete WebView.
    link.linkInteractionListener?.onClick(link)
    assertEquals(listOf("https://example.com/meldung"), opened)
  }

  @Test
  fun theDetailRendersWithoutAnInternetPermissionWebView() {
    render(connection())

    // Kein WebView-Knoten im Baum; der HTML-Rest ist reiner Text.
    rule.onAllNodesWithTag("detail_webview").assertCountEquals(0)
    rule.onNodeWithTag("connection_detail").assertIsDisplayed()
  }

  // --- Helfer --------------------------------------------------------------

  private fun render(connection: Connection, onBack: (() -> Unit)? = {}) {
    rule.setContent {
      FahrplanTheme(darkTheme = false) {
        ConnectionDetail(connection = connection, onBack = onBack)
      }
    }
    rule.waitForIdle()
  }

  private fun connection(
    cancelledArrival: Boolean = false,
    noticeLink: String? = null,
  ): Connection {
    val noticeHtml =
      if (noticeLink != null) {
        "<p>Ersatzverkehr: <a href=\"$noticeLink\">Meldung</a></p>"
      } else {
        "<p>Gleis gesperrt</p><script>alert(1)</script>"
      }

    return Connection(
      depart = "11:36",
      arrive = "12:15",
      duration = "00:39",
      interchange = 1,
      notices = listOf(Notice(type = "lineInfo", title = "Baustelle", subtitle = "Linie R")),
      legs =
        listOf(
          Leg(
            line = "16135",
            product = "Regionalzug",
            symbol = "REG",
            code = "0",
            destination = "Meran",
            durationMin = 39,
            departure =
              StopPoint(
                id = "66000468",
                name = "Bozen, Bahnhof Bozen",
                platform = "1A",
                planned = "11:35",
                realtime = "11:36",
                date = "2026-12-29",
                punctuality = Punctuality.Known(1),
              ),
            arrival =
              StopPoint(
                id = "66000210",
                name = "Meran, Bahnhof Meran",
                platform = "1",
                planned = "12:15",
                realtime = "12:15",
                date = "2026-12-29",
                punctuality = Punctuality.Known(0),
              ),
            intermediateStops =
              listOf(
                TripStop(
                  id = "66000454",
                  name = "Terlan, Bahnhof Terlan - Andrian",
                  place = "Terlan",
                  time = "11:53",
                  delayMin = 0,
                  platform = "2",
                ),
                TripStop(
                  id = "66002421",
                  name = "Gargazon, Bahnhof Gargazon",
                  place = "Gargazon",
                  time = "12:00",
                  delayMin = null,
                  platform = "2",
                  skipped = true,
                ),
              ),
            notices = listOf(Notice(type = "tripInfo", title = "Hinweis", html = noticeHtml)),
            modeType = "6",
          ),
          Leg(
            line = "201",
            product = "Stadtbus",
            symbol = "BUS",
            code = "5",
            destination = "Meran, Therme",
            durationMin = 8,
            departure =
              StopPoint(
                name = "Meran, Bahnhof Meran",
                platform = "C",
                planned = "12:20",
                realtime = "12:20",
                punctuality = Punctuality.Known(0),
              ),
            arrival =
              StopPoint(
                name = "Meran, Therme",
                planned = "12:28",
                realtime = "12:20",
                cancelled = cancelledArrival,
                punctuality = Punctuality.Unknown,
              ),
            modeType = "5",
          ),
        ),
    )
  }
}
