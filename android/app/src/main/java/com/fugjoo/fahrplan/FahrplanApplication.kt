package com.fugjoo.fahrplan

import android.app.Application
import dagger.hilt.android.HiltAndroidApp

/** Einstiegspunkt fuer Hilt; das Theme und die Netzanbindung haengen daran. */
@HiltAndroidApp class FahrplanApplication : Application()
