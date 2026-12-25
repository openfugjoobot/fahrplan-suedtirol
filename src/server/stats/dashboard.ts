import { createCompanionStore } from "@/server/companion/store";
import { createDeviceStore } from "@/server/push/devices";
import { createPushStore } from "@/server/push/store";
import { flushStats } from "./recorder";
import { buildReport, type LiveNumbers, type Report } from "./report";
import { createStatsStore } from "./store";

/*
  Ein Lesevorgang für Dashboard und JSON-Ausgabe. `days` kommt von außen
  (`lastDays(range, dayInRome())`), damit hier keine Uhr steckt und die
  Auswahl in der Seite bzw. der Route bleibt.
*/

async function readLive(): Promise<LiveNumbers> {
  try {
    const [companion, push, devices] = await Promise.all([
      createCompanionStore().read(),
      createPushStore().read(),
      createDeviceStore().read(),
    ]);
    const running = Object.values(companion.journeys).filter(
      (journey) =>
        journey.state.phase !== "done" && journey.state.phase !== "cancelled",
    ).length;
    return {
      companions: running,
      pushSubscriptions: Object.keys(push.subscriptions).length,
      devices: Object.keys(devices.devices).length,
    };
  } catch {
    return { companions: null, pushSubscriptions: null, devices: null };
  }
}

export async function readUsageReport(days: readonly string[]): Promise<Report> {
  const store = createStatsStore();
  // Den eigenen Puffer vor dem Lesen schreiben, damit der Stand nicht hinterherhinkt.
  await flushStats(store).catch(() => undefined);
  const [docs, visitors, labels, live] = await Promise.all([
    store.readDays(days),
    store.visitors(days),
    store.readLabels(),
    readLive(),
  ]);
  return buildReport({ days, docs, visitors, labels, live });
}
