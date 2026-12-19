import type { BadgeId } from "@/domain/journeyLog";
import type { MessageKey } from "@/i18n/messages";
import type { IconName } from "@/components/ui/Icon";

/** Anzeige je Abzeichen: nur vorhandene Icons und Katalogschluessel. */
export const BADGE_META: Record<BadgeId, { label: MessageKey; icon: IconName }> = {
  first: { label: "journey.badge.first", icon: "route" },
  five: { label: "journey.badge.five", icon: "star" },
  ten: { label: "journey.badge.ten", icon: "star-filled" },
  transfer: { label: "journey.badge.transfer", icon: "arrow-left-right" },
  train: { label: "journey.badge.train", icon: "train-front" },
  bus: { label: "journey.badge.bus", icon: "bus" },
  cableway: { label: "journey.badge.cableway", icon: "cable-car" },
  explorer: { label: "journey.badge.explorer", icon: "map-pin" },
  streak3: { label: "journey.badge.streak3", icon: "calendar" },
};
