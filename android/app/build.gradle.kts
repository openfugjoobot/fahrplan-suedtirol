import org.gradle.api.tasks.PathSensitivity

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.compose.compiler)
  alias(libs.plugins.kotlin.serialization)
  alias(libs.plugins.hilt)
  alias(libs.plugins.ksp)
}

android {
  namespace = "com.fugjoo.fahrplan"
  compileSdk = 36
  defaultConfig {
    applicationId = "com.fugjoo.fahrplan"
    minSdk = 26
    targetSdk = 36
    versionCode = 1
    versionName = "1.0"
    // Ohne Runner laesst sich kein androidTest bauen oder starten.
    testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    // Adresse der eigenen API (contracts/openapi.yaml). Kein Hostname im Code;
    // Release liest sie hier, Debug nimmt die gebuendelten Vertragsdateien.
    buildConfigField("String", "API_BASE_URL", "\"https://fahrplan-suedtirol.vercel.app/\"")
  }

  buildTypes {
    release {
      isMinifyEnabled = false
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
    }
  }
  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_21
    targetCompatibility = JavaVersion.VERSION_21
  }
  buildFeatures {
    compose = true
    aidl = false
    // API_BASE_URL kommt aus BuildConfig, nicht aus einer Konstanten im Code.
    buildConfig = true
    shaders = false
  }

  testOptions {
    // Robolectric braucht die echten Ressourcen (Schriftdateien, Farben), sonst
    // scheitern die Compose-Tests an einem leeren ResourceTable.
    unitTests {
      isIncludeAndroidResources = true
      isReturnDefaultValues = true
    }
  }

  packaging {
    resources {
      excludes += "/META-INF/{AL2.0,LGPL2.1}"
    }
  }
}

kotlin {
  // Java 21: Robolectric braucht fuer den Sandbox von compileSdk 36 mindestens
  // Java 21 (mit 17: "Android SDK 36 requires Java 21"). Das Template loest
  // fehlende JDKs ueber den foojay-Resolver auf.
  jvmToolchain(21)
}

dependencies {
  val composeBom = platform(libs.androidx.compose.bom)
  implementation(composeBom)
  testImplementation(composeBom)
  androidTestImplementation(composeBom)

  // Core Android dependencies
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.activity.compose)

  // Arch Components
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.viewmodel.compose)

  // Compose
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.compose.material3)
  // Tooling
  debugImplementation(libs.androidx.compose.ui.tooling)
  debugImplementation(libs.androidx.compose.ui.test.manifest)

  // Dependency Injection
  implementation(libs.hilt.android)
  implementation(libs.androidx.hilt.navigation.compose)
  ksp(libs.hilt.compiler)

  // Netz und Serialisierung (Vertrag: contracts/openapi.yaml)
  implementation(libs.retrofit)
  implementation(libs.retrofit.kotlinx.serialization)
  implementation(libs.kotlinx.serialization.json)
  implementation(platform(libs.okhttp.bom))
  implementation(libs.okhttp)
  implementation(libs.okhttp.logging.interceptor)

  // Einstellungen und gespeicherter Zustand
  implementation(libs.androidx.datastore.preferences)

  // Local tests: jUnit, Coroutines, Robolectric, Compose UI Test
  testImplementation(libs.junit)
  testImplementation(libs.kotlinx.coroutines.test)
  testImplementation(libs.okhttp.mockwebserver)
  testImplementation(libs.robolectric)
  testImplementation(libs.androidx.test.core)
  testImplementation(libs.androidx.test.ext.junit)
  testImplementation(libs.androidx.compose.ui.test.junit4)

  // Screenshot-Goldens als JVM-Test (Robolectric rendert, Roborazzi vergleicht).
  testImplementation(libs.roborazzi)
  testImplementation(libs.roborazzi.compose)

  // Instrumented tests: jUnit rules and runners
  androidTestImplementation(libs.androidx.compose.ui.test.junit4)
  androidTestImplementation(libs.androidx.test.core)
  androidTestImplementation(libs.androidx.test.ext.junit)
  androidTestImplementation(libs.androidx.test.runner)
  androidTestImplementation(libs.androidx.test.espresso.core)

  // Navigation
  implementation(libs.androidx.navigation3.ui)
  implementation(libs.androidx.navigation3.runtime)
  implementation(libs.androidx.lifecycle.viewmodel.navigation3)
}

/*
 * Screenshot-Goldens.
 *
 * Die Bilder liegen unter `app/src/testDebug/screenshots/` und sind
 * eingecheckt. Ohne `-Pscreenshot.record` prueft `testDebugUnitTest` gegen sie
 * (fehlendes Bild = Fehler); mit `-Pscreenshot.record` schreibt es sie neu.
 * Die Goldens sind Eingabe des Testtasks, damit ein geaendertes Bild den Lauf
 * nicht als UP-TO-DATE durchrutschen laesst.
 */
val screenshotRecordMode = providers.gradleProperty("screenshot.record").isPresent

tasks.withType<Test>().configureEach {
  systemProperty("fahrplan.screenshot.record", screenshotRecordMode.toString())
}

tasks.matching { it.name == "testDebugUnitTest" }.configureEach {
  inputs
    .dir(layout.projectDirectory.dir("src/testDebug/screenshots"))
    .withPropertyName("screenshotGoldens")
    .withPathSensitivity(PathSensitivity.RELATIVE)
}

val resetScreenshotResults =
  tasks.register<Delete>("resetScreenshotResults") {
    group = "verification"
    description = "Loescht das letzte Testergebnis, damit ein Record-Lauf neu schreibt."
    delete(layout.buildDirectory.dir("test-results/testDebugUnitTest"))
  }

// Fail fast: ohne -Pscreenshot.record wuerde der Lauf nur pruefen. Die Pruefung
// steht in der Konfiguration (nicht in einer Task-Action), damit der
// Configuration Cache keine Skript-Referenz speichern muss.
if (
  gradle.startParameter.taskNames.any { it.substringAfterLast(':') == "recordScreenshots" } &&
    !screenshotRecordMode
) {
  throw GradleException(
    "recordScreenshots braucht -Pscreenshot.record; ohne das Flag wuerde nur geprueft."
  )
}

tasks.matching { it.name == "testDebugUnitTest" }.configureEach {
  mustRunAfter(resetScreenshotResults)
}

tasks.register("verifyScreenshots") {
  group = "verification"
  description = "Prueft die Screenshot-Goldens (Roborazzi), ohne sie zu schreiben."
  dependsOn("testDebugUnitTest")
}

tasks.register("recordScreenshots") {
  group = "verification"
  description = "Schreibt die Screenshot-Goldens neu (mit -Pscreenshot.record)."
  dependsOn(resetScreenshotResults)
  dependsOn("testDebugUnitTest")
}
