import { appPath, type Locale } from "@/i18n/config";
import { getMessages, type MessageKey } from "@/i18n/messages";
import type { CompanionEvent } from "@/domain/companion";
import { motKindForLeg } from "@/domain/motKind";
import { shortLine, trainPrefix } from "@/lib/lineLabel";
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

type Text = (key: MessageKey, params?: Record<string, string | number>) => string;

/** Gattungsmerkmale einer Linie, wie sie im Ereignis mitgegeben werden. */
function lineInfo(event: CompanionEvent, prefix: "" | "next" = "") {
  return {
    symbol: value(event, `${prefix}symbol`) || undefined,
    product: value(event, `${prefix}product`),
    mot: value(event, `${prefix}mot`) || undefined,
    modeType: value(event, `${prefix}modeType`) || undefined,
    code: value(event, `${prefix}code`) || undefined,
  };
}

/**
 * Wie eine Linie im Meldungstext heisst.
 *
 * Busse und Bahnen sind nicht dasselbe: „Linie 201", aber „Zug R 23004". Die
 * Gattung stammt aus EFAs Codes (`mot`/`mode.type`/`symbol`) und dem Produkt
 * — nie aus dem Anzeigenamen. Steht das Kürzel schon in der Linie („R 17147"),
 * wird es nicht doppelt gesetzt.
 */
export function linePhrase(
  t: Text,
  line: string,
  info: { symbol?: string; product?: string; mot?: string; modeType?: string; code?: string },
): string {
  const number = line.trim() ? shortLine(line) : "";
  if (motKindForLeg(info) !== "train") {
    return t("companion.lineService", { line: number });
  }
  const prefix = trainPrefix(info.symbol, info.product ?? "");
  const schonDabei =
    Boolean(prefix) && number.toUpperCase().startsWith(String(prefix).toUpperCase());
  if (!prefix || schonDabei) return t("companion.lineTrain", { line: number });
  return t("companion.lineTrainKind", { kind: prefix, line: number });
}

/** "HH:MM" um Minuten verschieben (fuer „statt 17:25" in Verspaetungen). */
function shiftClock(clock: string, minutes: number): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock);
  if (!match) return clock;
  const total = (Number(match[1]) * 60 + Number(match[2]) + minutes + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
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

  const line = linePhrase(t, value(event, "line"), lineInfo(event));
  const nextLine = linePhrase(t, value(event, "nextLine"), lineInfo(event, "next"));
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
        body = t("companion.boardSoon.body", { stop, time, platform: platformNote });
      }
      break;
    case "board-now":
      if (walk) {
        title = t("companion.walkNow.title");
        body = t("companion.walkNow.body", { stop: walkTo });
      } else {
        title = t("companion.boardNow.title", { line });
        body = t("companion.boardNow.body", { stop, time, platform: platformNote });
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
      const nextPlatform = value(event, "nextPlatform");
      const nextPlatformNote = nextPlatform
        ? t("companion.platformNote", { platform: nextPlatform })
        : "";
      // Nach einem Fussweg ist es ein Einstieg, kein Umstieg.
      title = t(
        event.data.walk ? "companion.transfer.titleWalk" : "companion.transfer.title",
        { stop },
      );
      body =
        wait > 0
          ? t("companion.transfer.bodyWait", {
              line: nextLine,
              wait,
              time: value(event, "nextTime"),
              platform: nextPlatformNote,
            })
          : t("companion.transfer.body", {
              line: nextLine,
              time: value(event, "nextTime"),
              platform: nextPlatformNote,
            });
      break;
    }
    case "transfer-soon": {
      title = t(event.data.fromWalk ? "companion.transferSoon.titleWalk" : "companion.transferSoon.title", {
        min: value(event, "minutes"),
        line,
      });
      body = t("companion.transferSoon.body", { stop, time, platform: platformNote });
      break;
    }
    case "transfer-risk":
      title = t("companion.transferRisk.title");
      body = t("companion.transferRisk.body", {
        line: nextLine,
        time: value(event, "nextTime"),
      });
      break;
    case "arrived":
      title = t("companion.arrived.title");
      body = t("companion.arrived.body", { stop });
      break;
    case "delay": {
      const delayMin = Number(event.data.delayMin ?? 0);
      title = t("companion.delay.title", { min: delayMin, line });
      body = t("companion.delay.body", {
        stop,
        time,
        planned: shiftClock(time, -delayMin),
      });
      break;
    }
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
