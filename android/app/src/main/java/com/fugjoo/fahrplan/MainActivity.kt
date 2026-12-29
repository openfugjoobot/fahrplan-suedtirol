package com.fugjoo.fahrplan

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import com.fugjoo.fahrplan.feature.timetable.TimetableViewModel
import com.fugjoo.fahrplan.ui.navigation.FahrplanNav
import com.fugjoo.fahrplan.ui.theme.FahrplanTheme
import dagger.hilt.android.AndroidEntryPoint

/**
 * Der eine Einstieg der App.
 *
 * Eine normale `ComponentActivity` — kein `configChanges`, keine
 * Orientierungssperre: Drehung, Faltung und Sprachwechsel erzeugen sie neu,
 * der Zustand kommt aus dem ViewModel und dessen `SavedStateHandle`. Das Theme
 * liegt ueber der Navigation, die Kantenflaeche (`enableEdgeToEdge`) ueber
 * allem; die Bildschirme holen sich ihre Insets selbst.
 */
@AndroidEntryPoint
class MainActivity : ComponentActivity() {

  private val viewModel: TimetableViewModel by viewModels()

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    setContent {
      FahrplanTheme {
        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
          FahrplanNav(viewModel = viewModel)
        }
      }
    }
  }
}
