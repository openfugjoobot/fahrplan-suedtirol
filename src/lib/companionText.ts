import { appPath, type Locale } from "@/i18n/config";
import { getMessages, type MessageKey } from "@/i18n/messages";
import type { CompanionEvent } from "@/domain/companion";
import { shortStopName } from "@/lib/efaPlace";

export interface CompanionText {
  title: string;
  body: string;
  /** Stabiler Tag: Client und Server melden dasselbe Ereignis nur einmal. */
  tag: string;
  url: string;
}

function value(event: CompanionEvent, key: string): string {
  const raw = event.data[key];
  return raw == null ? "" : String(raw);
}

/**
 * Ereignis → kurzer Text für Benachrichtigung und Leiste.
 *
 * Dieselbe Funktion auf Client und Server: die Meldung klingt im Browser und
 * im Push gleich, und es gibt nur eine Stelle mit den Formulierungen.
 */
export function companionText(event: CompanionEvent, locale: Locale): CompanionText {
  const messages = getMessages(locale);
  const t = (key: MessageKey, params?: Record<string, string | number>) => {
    const template = messages[key] ?? String(key);
    if (!params) return template;
    return template.replace(/\{(\w+)\}/g, (match, name: string) =>
      name in params ? String(params[name]) : match,
    );
  };

  const line = value(event, "line");
  const stop = value(event, "stop");
  const time = value(event, "time");
  const platform = value(event, "platform");
  const platformNote = platform ? t("companion.platformNote", { platform }) : "";

  let title = t("companion.title");
  let body = "";

  const walk = Boolean(event.data.walk);
  const to = value(event, "to");
  // Fusswege melden den kurzen Haltestellennamen („Fußweg nach Vill").
  const walkTo = shortStopName(to);

  switch (event.kind) {
    case "board-soon":
      if (walk) {
        title = t("companion.walkSoon.title", { min: value(event, "minutes") });
        body = t("companion.walkSoon.body", { stop: walkTo });
      } else {
        title = t("companion.boardSoon.title", { min: value(event, "minutes"), line });
        body = `${stop}${platformNote} · ${time}`;
      }
      break;
    case "board-now":
      if (walk) {
        title = t("companion.walkNow.title");
        body = t("companion.walkNow.body", { stop: walkTo });
      } else {
        title = t("companion.boardNow.title", { line });
        body = `${stop}${platformNote}`;
      }
      break;
    case "boarded":
      if (walk) {
        title = t("companion.walkStarted.title");
        body = t("companion.walkStarted.body", { stop: walkTo });
      } else {
        title = t("companion.boarded.title", { line });
        body = t("companion.boarded.body", { stop: to });
      }
      break;
    case "alight-soon": {
      const stops = Number(event.data.stopsRemaining ?? 0);
      if (stops <= 1) {
        title = t("companion.alightSoon.title", { stop });
        body = t("companion.alightSoon.body");
      } else {
        title = t("companion.alightSoon.titleStops", { count: stops });
        body = t("companion.alightSoon.bodyStops", { count: stops, stop });
      }
      break;
    }
    case "transfer": {
      const wait = Number(event.data.waitMin ?? 0);
      title = t("companion.transfer.title", { stop });
      body =
        wait > 0
          ? t("companion.transfer.bodyWait", {
              line: value(event, "nextLine"),
              wait,
              platform: value(event, "nextPlatform"),
            })
          : t("companion.transfer.body", {
              line: value(event, "nextLine"),
              time: value(event, "nextTime"),
            });
      break;
    }
    case "transfer-soon":
      title = t("companion.transferSoon.title", { min: value(event, "minutes"), line });
      body = `${stop}${platformNote}`;
      break;
    case "transfer-risk":
      title = t("companion.transferRisk.title");
      body = t("companion.transferRisk.body", {
        line: value(event, "nextLine"),
        time: value(event, "nextTime"),
      });
      break;
    case "arrived":
      title = t("companion.arrived.title");
      body = t("companion.arrived.body", { stop });
      break;
    case "delay":
      title = t("companion.delay.title", { min: value(event, "delayMin") });
      body = t("companion.delay.body", { line, stop, time });
      break;
    case "cancelled":
      title = t("companion.cancelled.title");
      body = t("companion.cancelled.body", { line, time });
      break;
    case "platform-change":
      title = t("companion.platformChange.title");
      body = t("companion.platformChange.body", {
        stop,
        platform: value(event, "platform"),
        planned: value(event, "planned"),
      });
      break;
    case "notice":
      title = value(event, "title") || t("messages.title");
      body = t("companion.notice.body");
      break;
    case "missed":
      title = t("companion.missed.title");
      body = t("companion.missed.body", { line, time });
      break;
  }

  return {
    title,
    body,
    tag: event.key,
    url: `/${appPath(locale)}?companion=1`,
  };
}
