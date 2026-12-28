/**
 * Prüft, ob ein Push-Endpunkt ein echter, öffentlicher Push-Dienst sein kann.
 *
 * Warum das nötig ist: Das Abo wird unauthentisiert gespeichert
 * (`POST /api/push`) und beim nächsten Cron-Lauf ruft `web-push`
 * `sendNotification` auf genau diese Adresse auf. Mit `z.string().url()` war
 * das eine offene Tür ins eigene Netz — `http://169.254.169.254/…`,
 * `http://10.0.0.5:6379/` oder `http://localhost:3000/…` wurden angenommen und
 * vom Server abgefeuert (blindes SSRF).
 *
 * Grenze der Prüfung: sie sieht nur die Zeichenkette. Ein Hostname, der erst
 * zur Zustellzeit auf eine interne Adresse zeigt (DNS-Rebinding), kommt durch.
 * Deshalb zusätzlich `https` — echte Push-Dienste sind immer TLS, und damit
 * fällt die billige Variante weg. Eine Auflösung beim Senden wäre die
 * vollständige Lösung; sie kostet einen DNS-Lookup pro Zustellung.
 */

/** Öffentlich erreichbare Push-Dienste sind HTTPS. */
const REQUIRED_PROTOCOL = "https:";

function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;

  if (host === "localhost" || host === "::1" || host === "::") return true;
  if (
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localdomain") ||
    host.endsWith(".home.arpa")
  ) {
    return true;
  }

  // Reine Ziffernfolge: "2130706433" ist 127.0.0.1 in Dezimalform.
  if (/^\d+$/.test(host)) return true;

  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (v4) {
    const a = Number(v4[1] ?? NaN);
    const b = Number(v4[2] ?? NaN);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return true;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Link-local, Cloud-Metadaten
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // Multicast und reserviert
    return false;
  }

  // IPv6: Loopback, Link-local (fe80::/10), Unique-Local (fc00::/7).
  // Nur fuer Literale — ein Hostname darf nicht anfangen wie ein Praefix
  // (sonst fiele "fcm.googleapis.com" durch).
  if (host.includes(":")) {
    if (host.startsWith("::") || host.startsWith("fe80") || /^f[cd]/.test(host)) return true;
  }

  return false;
}

export function isSafePushEndpoint(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== REQUIRED_PROTOCOL) return false;
  return !isPrivateHost(url.hostname);
}
