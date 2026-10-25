/**
 * Früher Abgriff des Installations-Angebots.
 *
 * `beforeinstallprompt` kann feuern, BEVOR die App geladen ist. Ein Listener in
 * einer React-Komponente kommt dafür zu spät: das Ereignis wäre verloren und
 * der Menüeintrag würde nie den Systemdialog zeigen können. Deshalb steht
 * dieses kurze Skript inline im Layout (vor der App) und legt das Ereignis
 * beiseite.
 *
 * `preventDefault` ist Absicht: nur ein festgehaltenes Ereignis lässt sich
 * später über `prompt()` auslösen.
 */
export const INSTALL_EVENT_GLOBAL = "__openclawInstallEvent";
export const INSTALL_AVAILABLE_EVENT = "openclaw:install-available";
export const INSTALL_DONE_EVENT = "openclaw:install-done";

export const INSTALL_CAPTURE = `
(function () {
  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    window.${INSTALL_EVENT_GLOBAL} = event;
    window.dispatchEvent(new Event("${INSTALL_AVAILABLE_EVENT}"));
  });
  window.addEventListener("appinstalled", function () {
    window.${INSTALL_EVENT_GLOBAL} = null;
    window.dispatchEvent(new Event("${INSTALL_DONE_EVENT}"));
  });
})();
`;
