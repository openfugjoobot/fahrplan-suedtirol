import { getDepartures } from "@/server/usecases/departures";
import { getMessages } from "@/server/usecases/messages";
import { getTripRun } from "@/server/usecases/tripRun";
import { createPushStore } from "@/server/push/store";
import { sendPushNotification } from "@/server/push/send";
import { createCompanionStore } from "./store";
import { dispatchCompanions, type CompanionDispatchResult } from "./evaluate";

/** Produktiver Lauf: echte EFA-Daten, echter Store, echter Versand. */
export async function runCompanionDispatch(): Promise<CompanionDispatchResult> {
  return dispatchCompanions({
    store: createCompanionStore(),
    pushStore: createPushStore(),
    fetchTripRun: (params) => getTripRun(params),
    fetchDepartures: (stop, limit, options) => getDepartures(stop, limit, options),
    fetchMessages: (locale) => getMessages(locale),
    send: sendPushNotification,
  });
}
