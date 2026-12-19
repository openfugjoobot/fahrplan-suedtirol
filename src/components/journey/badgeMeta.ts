import type { BadgeId } from "@/domain/journeyLog";
import type { MessageKey } from "@/i18n/messages";
import type { IconName } from "@/components/ui/Icon";

/** Anzeige je Abzeichen: nur vorhandene Icons und Katalogschluessel. */
export const BADGE_META: Record<BadgeId, { label: MessageKey; icon: IconName }> = {
  trips: { label: "journey.badge.trips", icon: "star-filled" },
  lines: { label: "journey.badge.lines", icon: "route" },
  streak: { label: "journey.badge.streak", icon: "calendar" },
  weekend: { label: "journey.badge.weekend", icon: "sun" },
  transfer: { label: "journey.badge.transfer", icon: "arrow-left-right" },
  train: { label: "journey.badge.train", icon: "train-front" },
  bus: { label: "journey.badge.bus", icon: "bus" },
  cableway: { label: "journey.badge.cableway", icon: "cable-car" },
  allModes: { label: "journey.badge.allModes", icon: "layers" },
  roundTrip: { label: "journey.badge.roundTrip", icon: "repeat" },
};
