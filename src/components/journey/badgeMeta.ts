import type { BadgeId } from "@/domain/journeyLog";
import type { MessageKey } from "@/i18n/messages";
import type { IconName } from "@/components/ui/Icon";

/**
 * Anzeige je Abzeichen: nur vorhandene Icons und Katalogschluessel. `desc`
 * sagt in einem Satz, wie man das Abzeichen bekommt — der Status darunter
 * nennt nur noch Level und naechstes Ziel (Wunsch 23.12.).
 */
export const BADGE_META: Record<
  BadgeId,
  { label: MessageKey; desc: MessageKey; icon: IconName }
> = {
  trips: {
    label: "journey.badge.trips",
    desc: "journey.badge.trips.desc",
    icon: "star-filled",
  },
  lines: {
    label: "journey.badge.lines",
    desc: "journey.badge.lines.desc",
    icon: "route",
  },
  streak: {
    label: "journey.badge.streak",
    desc: "journey.badge.streak.desc",
    icon: "calendar",
  },
  weekend: {
    label: "journey.badge.weekend",
    desc: "journey.badge.weekend.desc",
    icon: "sun",
  },
  transfer: {
    label: "journey.badge.transfer",
    desc: "journey.badge.transfer.desc",
    icon: "arrow-left-right",
  },
  roundTrip: {
    label: "journey.badge.roundTrip",
    desc: "journey.badge.roundTrip.desc",
    icon: "repeat",
  },
  train: {
    label: "journey.badge.train",
    desc: "journey.badge.train.desc",
    icon: "train-front",
  },
  bus: {
    label: "journey.badge.bus",
    desc: "journey.badge.bus.desc",
    icon: "bus",
  },
  cableway: {
    label: "journey.badge.cableway",
    desc: "journey.badge.cableway.desc",
    icon: "cable-car",
  },
  allModes: {
    label: "journey.badge.allModes",
    desc: "journey.badge.allModes.desc",
    icon: "layers",
  },
};

/**
 * Abzeichen nach Thema. Die Reihenfolge der Gruppen und ihrer Eintraege ist
 * die Anzeige-Reihenfolge; sie folgt der Gliederung in `BADGE_IDS` (Stufen →
 * Fahrverhalten → Verkehrsmittel). Jedes Abzeichen steht genau einmal darin —
 * das haelt `badgeMeta.test.ts` fest.
 */
export const BADGE_GROUPS = [
  {
    id: "level",
    label: "journey.group.level",
    badgeIds: ["trips", "lines", "streak", "weekend"],
  },
  {
    id: "habits",
    label: "journey.group.habits",
    badgeIds: ["transfer", "roundTrip"],
  },
  {
    id: "modes",
    label: "journey.group.modes",
    badgeIds: ["train", "bus", "cableway", "allModes"],
  },
] as const satisfies readonly {
  id: string;
  label: MessageKey;
  badgeIds: readonly BadgeId[];
}[];
