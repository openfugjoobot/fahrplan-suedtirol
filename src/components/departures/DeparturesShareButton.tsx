"use client";

import { useT } from "@/i18n/provider";
import type { Departure } from "@/domain/departure";
import { ShareActionButton } from "@/components/ui/ShareActionButton";
import { departuresShareText } from "@/components/results/shareText";
import { departuresShareUrl } from "@/components/results/shareUrl";

export interface ShareableStop {
  id: string;
  name: string;
  place?: string;
  coords?: string;
}

/**
 * Die Abfahrten einer Haltestelle teilen: Text der nächsten Abfahrten plus
 * Deep-Link auf genau diese Haltestelle.
 *
 * Der Mechanismus steht in `ui/ShareActionButton` — hier nur der Inhalt.
 */
export function DeparturesShareButton({
  stop,
  departures,
  label,
}: {
  stop: ShareableStop;
  departures: Departure[];
  label?: string;
}) {
  const t = useT();
  return (
    <ShareActionButton
      label={label ?? t("departures.share")}
      iconSize={16}
      tone="muted"
      payload={() => ({
        text: departuresShareText({ stopName: stop.name, place: stop.place, departures }),
        url: departuresShareUrl({
          base: window.location.origin + window.location.pathname,
          stop,
        }),
      })}
    />
  );
}
