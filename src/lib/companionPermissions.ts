import type { Locale } from "@/i18n/config";
import { requestMessagePushOnStart } from "@/lib/messagePush";

/**
 * Beim Aktivieren des Fahrtbegleiters die beiden Geraete-Freigaben anstossen,
 * falls sie noch offen sind:
 *
 *   - Standort: der Begleiter erkennt Ein- und Ausstieg nur mit GPS.
 *   - Benachrichtigungen: der Server meldet Verspaetungen und Umstiege, wenn
 *     der Tab zu ist.
 *
 * Beides passiert im Klick auf „Fahrt begleiten" und damit in einer echten
 * Nutzergeste — der Browser darf die Dialoge zeigen. Bereits erteilte oder
 * endgueltig abgelehnte Freigaben werden nicht erneut abgefragt; Push
 * respektiert ausserdem den Ausschalter in den Einstellungen
 * (`requestMessagePushOnStart`).
 */
export function requestCompanionPermissions(locale: Locale): void {
  void requestMessagePushOnStart(locale);

  if (typeof navigator === "undefined" || !("geolocation" in navigator)) return;

  const ask = () =>
    navigator.geolocation.getCurrentPosition(
      () => {},
      () => {},
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 15_000 },
    );

  const permissions = navigator.permissions;
  if (!permissions?.query) {
    // Ohne Permissions API bleibt nur der direkte Aufruf; der Browser fragt
    // selbst nur dann, wenn die Freigabe noch aussteht.
    ask();
    return;
  }

  permissions
    .query({ name: "geolocation" as PermissionName })
    .then((status) => {
      if (status.state === "prompt") ask();
    })
    // Safari/Firefox koennen die Abfrage ablehnen — dann wie ohne API.
    .catch(ask);
}
