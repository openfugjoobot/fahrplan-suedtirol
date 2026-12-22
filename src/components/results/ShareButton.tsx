"use client";

import { useT } from "@/i18n/provider";
import type { Connection } from "@/domain/connection";
import type { Stop } from "@/domain/stop";
import { ShareActionButton } from "@/components/ui/ShareActionButton";
import { shareText } from "./shareText";
import { shareUrl } from "./shareUrl";

export interface ShareContext {
  from: Stop | null;
  to: Stop | null;
  date: string;
  time: string;
  arrival: boolean;
}

/**
 * Verbindung teilen: Text plus Deep-Link derselben Suche.
 *
 * Der Mechanismus (Web-Share, Zwischenablage, Bestätigung) steht in
 * `ui/ShareActionButton` — hier steht nur, **was** geteilt wird.
 */
export function ShareButton({
  connection,
  context,
  label,
}: {
  connection?: Connection;
  context?: ShareContext;
  label?: string;
}) {
  const t = useT();
  if (!connection) return null;

  return (
    <ShareActionButton
      label={label ?? t("share.share")}
      iconSize={17}
      payload={() => ({
        text: shareText(connection),
        url:
          typeof window === "undefined"
            ? ""
            : context
              ? shareUrl({ base: window.location.origin + window.location.pathname, ...context, connection })
              : window.location.href,
      })}
    />
  );
}
