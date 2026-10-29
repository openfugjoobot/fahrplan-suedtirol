"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/provider";
import { Icon } from "@/components/ui/Icon";
import {
  INSTALL_AVAILABLE_EVENT,
  INSTALL_DONE_EVENT,
  INSTALL_EVENT_GLOBAL,
} from "./capture";
import { istInstalliert, merkeInstalliert } from "./installState";

/** Das Ereignis, das der Browser beim Installieren auslöst. */
interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * Install-Knopf für die Landing Page.
 *
 * Nutzt dasselbe festgehaltene `beforeinstallprompt`-Ereignis wie die Leiste in
 * der App (siehe `capture.ts`). Drei Zustände:
 *
 *   - Ereignis da: Knopf zeigt den Systemdialog (`prompt()`)
 *   - kein Ereignis, aber Browser ohne Angebot (iOS/Safari): Knopf erklärt den
 *     Weg über das Teilen-Menü
 *   - bereits installiert: Knopf verschwindet
 *
 * Der Knopf ist bewusst erst nach dem Mounten sichtbar: beim Server-Rendern
 * gibt es weder `window` noch das Ereignis, ein sofort gerenderter Knopf würde
 * beim ersten Bild flackern.
 */
export function InstallButton() {
  const t = useT();
  const [angebot, setAngebot] = useState<InstallEvent | null>(null);
  const [installiert, setInstalliert] = useState(false);
  const [bereit, setBereit] = useState(false);
  const [hinweis, setHinweis] = useState(false);

  useEffect(() => {
    /*
      Schon installiert (eigenes Fenster ODER gemerkt)? Dann gibt es nichts
      anzubieten. Vorher pruefte nur die Leiste in der App, nicht dieser Knopf:
      wer die App installiert hatte, sah auf der Landing Page bei jedem Besuch
      wieder „App installieren" (gemeldet 29.10.).
    */
    if (istInstalliert()) {
      setInstalliert(true);
      setBereit(true);
      return;
    }
    setBereit(true);
    const vorhanden = (window as unknown as Record<string, InstallEvent | null>)[
      INSTALL_EVENT_GLOBAL
    ];
    if (vorhanden) setAngebot(vorhanden);

    const onAvailable = () => {
      const ereignis = (window as unknown as Record<string, InstallEvent | null>)[
        INSTALL_EVENT_GLOBAL
      ];
      if (ereignis) setAngebot(ereignis);
    };
    const onDone = () => {
      merkeInstalliert();
      setInstalliert(true);
      setAngebot(null);
    };

    window.addEventListener(INSTALL_AVAILABLE_EVENT, onAvailable);
    window.addEventListener(INSTALL_DONE_EVENT, onDone);
    return () => {
      window.removeEventListener(INSTALL_AVAILABLE_EVENT, onAvailable);
      window.removeEventListener(INSTALL_DONE_EVENT, onDone);
    };
  }, []);

  /* Vor dem Mounten nichts zeichnen — sonst flackert der Knopf. */
  if (!bereit || installiert) return null;

  /*
    Klick: wenn der Browser ein Installationsangebot hat, SOFORT den
    Systemdialog zeigen — kein Zwischenschritt. Der Hinweistext erscheint nur,
    wenn es keinen Dialog gibt (iOS, Firefox): dort waere ein Tipp sonst
    wirkungslos, und niemand wuesste, dass es einen Weg ueber das Teilen-Menue
    gibt.
  */
  const klick = async () => {
    if (!angebot) {
      setHinweis((offen) => !offen);
      return;
    }
    setHinweis(false);
    await angebot.prompt();
    const wahl = await angebot.userChoice;
    if (wahl.outcome === "accepted") {
      merkeInstalliert();
      setInstalliert(true);
    }
  };

  return (
    <>
      <button type="button" className="fp-landing__cta fp-landing__cta--ghost" onClick={klick}>
        <Icon name="arrow-down" size={17} />
        {t("landing.install")}
      </button>
      {hinweis ? (
        <p className="fp-landing__installHint" role="status">
          {t("landing.installHint")}
        </p>
      ) : null}
    </>
  );
}
