import { getMessages } from "@/server/usecases/messages";
import { dispatchMessagePushes, type DispatchResult } from "./dispatch";
import { createPushStore } from "./store";
import { sendPushNotification } from "./send";

/** Produktiver Prueflauf: echte EFA-Meldungen, echter Store, echter Versand. */
export async function runPushDispatch(): Promise<DispatchResult> {
  return dispatchMessagePushes({
    store: createPushStore(),
    fetchMessages: (locale) => getMessages(locale),
    send: sendPushNotification,
  });
}
