import { NextResponse } from "next/server";
import { efaGet } from "@/efa/client";
import { cache } from "@/server/cache";

/*
  Der EFA-Probelauf ist die einzige Stelle, an der eine Anfrage direkt zu EFA
  geht, ohne dass ein Nutzer etwas sucht. Ohne Cache waere dieser Endpunkt der
  billigste Hebel gegen das Backend: jeder GET eine echte Anfrage. Zehn
  Sekunden reichen fuer den Monitor-Takt und fuer den Menschen, der nachsieht,
  und decken einen Welleneinbruch ab.
*/
const PROBE_TTL_SEC = 10;

export async function GET() {
  const efaOk = await cache.wrap("health:efa", PROBE_TTL_SEC, async () => {
    const probe = await efaGet(
      "XML_STOPFINDER_REQUEST",
      { type_sf: "any", name_sf: "Bozen" },
      { timeoutMs: 4000 },
    );
    return probe.ok;
  });

  let cacheOk = true;
  try {
    cache.ping();
  } catch {
    cacheOk = false;
  }

  const ok = efaOk && cacheOk;
  return NextResponse.json(
    {
      status: ok ? "ok" : "degraded",
      efa: efaOk ? "reachable" : "unreachable",
      cache: cacheOk ? "ok" : "error",
      time: new Date().toISOString(),
    },
    {
      status: ok ? 200 : 503,
      // Ein Statusbericht darf nie aus einem Cache kommen.
      headers: { "Cache-Control": "no-store" },
    },
  );
}
