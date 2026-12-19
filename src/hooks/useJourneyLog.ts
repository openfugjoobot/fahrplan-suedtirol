"use client";

import { useEffect, useState } from "react";
import { emptyJourneyLog, type JourneyLog } from "@/domain/journeyLog";
import { JOURNEY_CHANGE_EVENT, readJourneyLog } from "@/lib/journeyStorage";

/**
 * Fahrtenbuch im Browser. Startet leer (hydrationssicher) und liest nach dem
 * Einhängen aus `fahrplan:journey`; Aenderungen kommen per Event oder aus
 * einem anderen Tab (`storage`).
 */
export function useJourneyLog(): JourneyLog {
  const [log, setLog] = useState<JourneyLog>(() => emptyJourneyLog());

  useEffect(() => {
    const update = () => setLog(readJourneyLog());
    update();
    window.addEventListener(JOURNEY_CHANGE_EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(JOURNEY_CHANGE_EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);

  return log;
}
