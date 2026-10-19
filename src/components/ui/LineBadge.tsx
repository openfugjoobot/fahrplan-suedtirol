"use client";

/** Linien-Badge. Farbe nach Verkehrsmittel, Nummer immer lesbar. */
const MOT_STYLES: Record<string, string> = {
  train: "var(--line-train)",
  bus: "var(--line-bus)",
  cable: "var(--line-cable)",
  tram: "var(--line-tram)",
};

export function motOf(product: string, mot?: string): keyof typeof MOT_STYLES | "bus" {
  const value = `${product} ${mot ?? ""}`.toLowerCase();
  if (value.includes("zug") || value.includes("treno") || value.includes("train") || value.includes("regional")) return "train";
  if (value.includes("seilbahn") || value.includes("funi") || value.includes("cable")) return "cable";
  if (value.includes("tram") || value.includes("straßenbahn")) return "tram";
  return "bus";
}

export function LineBadge({ line, product, mot }: { line: string; product: string; mot?: string }) {
  const kind = motOf(product, mot);
  return (
    <span
      className="inline-grid h-6 min-w-[34px] place-items-center rounded-[var(--radius-badge)] px-1.5 text-[12px] font-extrabold text-white tabular"
      style={{ background: MOT_STYLES[kind] }}
    >
      {line || "–"}
    </span>
  );
}
