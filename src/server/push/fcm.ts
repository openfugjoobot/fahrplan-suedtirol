import { createSign } from "node:crypto";
import type { PushSendResult } from "./dispatch";
import type { DeviceRecord } from "./devices";

/*
  FCM HTTP v1, ohne firebase-admin: Der Dienst will ein OAuth2-Token, das mit
  dem privaten Schluessel des Service Accounts signiert wird (JWT, RS256).
  `node:crypto` reicht dafuer — eine zusaetzliche Abhaengigkeit im Server
  waere nur ein weiterer Posten, der veralten kann.

  Konfiguration ueber `FCM_SERVICE_ACCOUNT` (der JSON-Inhalt der Datei, die
  Google ausgibt). Fehlt sie, ist Push nicht eingerichtet: Der Versand meldet
  „error“, der Rest der App bleibt unberuehrt.

  Nachrichten sind data-only (ADR 0003): Die App baut die Notification selbst,
  damit Kanal, Tag und Deep Link bei ihr liegen.
*/

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/firebase.messaging";

export interface ServiceAccount {
  client_email: string;
  private_key: string;
  project_id: string;
  token_uri?: string;
}

/** Liest den Service Account aus der Umgebung; `null` heißt „nicht eingerichtet“. */
export function serviceAccountFromEnv(
  env: Record<string, string | undefined> = process.env,
): ServiceAccount | null {
  const raw = env.FCM_SERVICE_ACCOUNT?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ServiceAccount>;
    if (!parsed.client_email || !parsed.private_key || !parsed.project_id) return null;
    return {
      client_email: parsed.client_email,
      private_key: parsed.private_key.replace(/\\n/g, "\n"),
      project_id: parsed.project_id,
      token_uri: parsed.token_uri,
    };
  } catch {
    console.error("push: FCM_SERVICE_ACCOUNT ist kein JSON");
    return null;
  }
}

function base64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

/**
 * Signierter JWT fuer den Token-Endpunkt. Getrennt und oeffentlich, damit ein
 * Test die Signatur pruefen kann, ohne Google zu fragen.
 */
export function buildAssertion(
  account: ServiceAccount,
  now = Math.floor(Date.now() / 1000),
): string {
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({
      iss: account.client_email,
      scope: SCOPE,
      aud: account.token_uri ?? TOKEN_URL,
      iat: now,
      exp: now + 3600,
    }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  const signature = signer.sign(account.private_key);
  return `${header}.${claims}.${base64url(signature)}`;
}

export interface FcmDeps {
  fetch?: typeof fetch;
  account?: ServiceAccount | null;
  now?: () => number;
}

interface CachedToken {
  token: string;
  expiresAt: number;
}

/** Ein Token je Prozess; FCM-Tokens gelten eine Stunde. */
const tokenCache = new Map<string, CachedToken>();

async function accessToken(deps: FcmDeps, account: ServiceAccount): Promise<string | null> {
  const now = deps.now ? deps.now() : Date.now();
  const cached = tokenCache.get(account.client_email);
  if (cached && cached.expiresAt - 60_000 > now) return cached.token;

  const doFetch = deps.fetch ?? fetch;
  try {
    const response = await doFetch(account.token_uri ?? TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: buildAssertion(account, Math.floor(now / 1000)),
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) {
      console.error(`push: FCM-Token abgelehnt (${response.status})`);
      return null;
    }
    const body = (await response.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) return null;
    const ttl = (body.expires_in ?? 3600) * 1000;
    tokenCache.set(account.client_email, { token: body.access_token, expiresAt: now + ttl });
    return body.access_token;
  } catch (error) {
    console.error(`push: FCM-Token nicht erreichbar (${(error as Error).message})`);
    return null;
  }
}

/** FCM meldet ein totes Token so — das Geraet wird dann entfernt. */
function isUnregistered(status: number, body: unknown): boolean {
  if (status === 404) return true;
  const text = JSON.stringify(body ?? "");
  return (
    text.includes("UNREGISTERED") ||
    text.includes("INVALID_ARGUMENT") && text.includes("registration token")
  );
}

/**
 * Schickt eine Meldung an ein Geraet. `gone` heißt: Token ist tot, die
 * Registrierung darf weg — andere Geraete duerfen davon nichts merken.
 */
export async function sendFcm(
  device: DeviceRecord,
  data: Record<string, string>,
  deps: FcmDeps = {},
): Promise<PushSendResult> {
  const account = deps.account ?? serviceAccountFromEnv();
  if (!account) return "error";
  const token = await accessToken(deps, account);
  if (!token) return "error";

  const doFetch = deps.fetch ?? fetch;
  const url = `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`;
  try {
    const response = await doFetch(url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token: device.pushToken,
          data,
          android: { priority: "high" },
        },
      }),
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) return "ok";
    const body = await response.json().catch(() => null);
    if (isUnregistered(response.status, body)) return "gone";
    console.error(`push: FCM antwortet ${response.status}`);
    return "error";
  } catch (error) {
    console.error(`push: FCM nicht erreichbar (${(error as Error).message})`);
    return "error";
  }
}
