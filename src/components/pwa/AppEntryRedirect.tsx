"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Startet die installierte App in der Auskunft, nicht auf der Landing Page.
 *
 * Warum auf der Landing Page und nicht in der `start_url`: Chrome bietet
 * „App installieren" nur an, wenn die `start_url` ein Pfad ist, den es selbst
 * als Einstieg akzeptiert. Mit `/de/fahrplan` verweigerte es die Installation
 * (`ERR_INVALID_URL`, nur „Verknüpfung erstellen"); mit `/de/landing` ging es
 * (beides 12.11. beobachtet). Also startet die Installation auf der Landing
 * Page — und springt von dort sofort weiter, weil das Fenster als App läuft.
 *
 * `display-mode: standalone` unterscheidet App-Fenster und Browser-Tab: im Tab
 * bleibt die Landing Page stehen, wie sie soll.
 */
export function AppEntryRedirect({ href }: { href: string }) {
  const router = useRouter();

  useEffect(() => {
    /*
      Aus der App heraus geoeffnet („Über diese App“ in den Einstellungen):
      stehen bleiben. Auf iOS laeuft auch das neue Fenster als App-Fenster,
      ohne diesen Ausstieg waere die Landing Page sofort wieder weg.
    */
    if (new URLSearchParams(window.location.search).has("browse")) return;
    const alsApp =
      window.matchMedia?.("(display-mode: standalone)").matches === true ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    if (!alsApp) return;
    // `replace`: die Landing Page soll nicht im Verlauf der App stehen.
    router.replace(href);
  }, [router, href]);

  return null;
}
