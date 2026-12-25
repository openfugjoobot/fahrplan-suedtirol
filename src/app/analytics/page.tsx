import { Fragment } from "react";
import { readUsageReport } from "@/server/stats/dashboard";
import type { Report } from "@/server/stats/report";
import { statsBackend, statsEnabled } from "@/server/stats/store";
import { dayInRome, lastDays, WEEKDAY_SHORT } from "@/server/stats/time";
import { parseRange, RANGES, RANGE_LABELS } from "./range";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const number = new Intl.NumberFormat("de-DE");
const stamp = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Rome",
  dateStyle: "medium",
  timeStyle: "short",
});

function num(value: number): string {
  return number.format(value);
}

function share(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * 100) : 0;
}

/** Anteil als Text; ohne Nenner ein Strich statt einer irreführenden 0 %. */
function shareOf(value: number, total: number): string {
  return total > 0 ? `${share(value, total)} %` : "—";
}

function perVisitor(value: number, visitors: number): string {
  if (visitors <= 0) return "—";
  return (value / visitors).toLocaleString("de-DE", { maximumFractionDigits: 1 });
}

function width(value: number, max: number): string {
  if (max <= 0 || value <= 0) return "0%";
  return `${Math.max(2, Math.round((value / max) * 100))}%`;
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const params = await searchParams;
  const range = parseRange(params.range);

  let report: Report | null = null;
  let failure: string | null = null;
  try {
    report = await readUsageReport(lastDays(range, dayInRome()));
  } catch (error) {
    console.error("analytics: report failed", error);
    failure = "Die Statistik konnte nicht gelesen werden. Steht Upstash Redis?";
  }

  const backend = statsBackend();
  const enabled = statsEnabled();

  return (
    <main className="an-page">
      <header className="an-header">
        <div>
          <h1 className="an-title">Nutzung</h1>
          <p className="an-sub">
            Anonyme Auswertung · {RANGE_LABELS[range]} · Stand{" "}
            {report ? stamp.format(new Date(report.generatedAt)) : "—"}
          </p>
        </div>
        <nav className="an-ranges" aria-label="Zeitraum">
          {RANGES.map((entry) => (
            <a
              key={entry}
              className="an-range"
              href={`/analytics?range=${entry}`}
              aria-current={entry === range ? "page" : undefined}
            >
              {RANGE_LABELS[entry]}
            </a>
          ))}
          <a className="an-range" href={`/analytics/report?range=${range}`}>
            JSON
          </a>
        </nav>
      </header>

      <p className="an-note">
        Gezählt wird nur, was den Server erreicht. Viele Antworten kommen aus
        dem Zwischenspeicher und werden dort beantwortet, ohne dass die App
        nachfragt. Die Zahlen sind deshalb Untergrenzen der echten Nutzung.
      </p>
      <p className="an-note an-pull-hint">Zum Aktualisieren nach unten ziehen.</p>

      {!enabled && (
        <p className="an-warn">
          Die Statistik ist abgeschaltet (<code>STATS_ENABLED=0</code>). Es wird
          nichts geschrieben.
        </p>
      )}
      {enabled && backend === "memory" && (
        <p className="an-warn">
          Kein gemeinsamer Speicher: ohne Upstash Redis zeigt diese Seite nur
          den Stand dieser Instanz. Für echte Zahlen{" "}
          <code>UPSTASH_REDIS_REST_URL</code> und{" "}
          <code>UPSTASH_REDIS_REST_TOKEN</code> setzen.
        </p>
      )}
      {failure && <p className="an-warn">{failure}</p>}

      {report && (
        <>
          <section className="an-kpis" aria-label="Kennzahlen">
            <div className="an-kpi">
              <span className="an-kpi__value">{num(report.totals.visitors)}</span>
              <span className="an-kpi__label">Besucher (grob geschätzt)</span>
            </div>
            <div className="an-kpi">
              <span className="an-kpi__value">{num(report.totals.api)}</span>
              <span className="an-kpi__label">API-Aufrufe</span>
            </div>
            <div className="an-kpi">
              <span className="an-kpi__value">{num(report.totals.searches)}</span>
              <span className="an-kpi__label">Verbindungssuchen</span>
            </div>
            <div className="an-kpi">
              <span className="an-kpi__value">{num(report.totals.departures)}</span>
              <span className="an-kpi__label">Abfahrtsmonitor-Aufrufe</span>
            </div>
            <div className="an-kpi">
              <span className="an-kpi__value">
                {num(report.totals.companionsStarted)}
              </span>
              <span className="an-kpi__label">Fahrtbegleiter gestartet</span>
              <span className="an-kpi__extra">
                {num(report.totals.companionsFinished)} angekommen ·{" "}
                {num(report.totals.companionsCancelled)} abgebrochen
              </span>
            </div>
            <div className="an-kpi">
              <span className="an-kpi__value">
                {report.live.companions === null ? "—" : num(report.live.companions)}
              </span>
              <span className="an-kpi__label">Begleiter gerade aktiv</span>
            </div>
            <div className="an-kpi">
              <span className="an-kpi__value">
                {report.live.pushSubscriptions === null
                  ? "—"
                  : num(report.live.pushSubscriptions)}
              </span>
              <span className="an-kpi__label">Push-Abos</span>
              <span className="an-kpi__extra">
                +{num(report.totals.pushSubscribed)} neu · −
                {num(report.totals.pushUnsubscribed)} abgemeldet
              </span>
            </div>
            <div className="an-kpi">
              <span className="an-kpi__value">
                {report.live.devices === null ? "—" : num(report.live.devices)}
              </span>
              <span className="an-kpi__label">Registrierte Geräte</span>
              <span className="an-kpi__extra">
                +{num(report.totals.devicesRegistered)} neu im Zeitraum
              </span>
            </div>
            <div className="an-kpi">
              <span className="an-kpi__value">{num(report.totals.errors)}</span>
              <span className="an-kpi__label">
                Fehlerantworten ({share(report.totals.errors, report.totals.api)} %)
              </span>
            </div>
          </section>

          <div className="an-grid">
            <section className="an-card">
              <h2 className="an-card__title">Aufrufe je Tag</h2>
              {report.days.length === 0 ? (
                <p className="an-empty">Noch keine Daten.</p>
              ) : (
                <table className="an-table">
                  <thead>
                    <tr>
                      <th scope="col">Tag</th>
                      <th scope="col" className="an-num">
                        Aufrufe
                      </th>
                      <th scope="col" className="an-num">
                        Besucher
                      </th>
                      <th scope="col" className="an-num">
                        Suchen
                      </th>
                      <th scope="col" className="an-num">
                        Abfahrten
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.days.map((day) => (
                      <tr key={day.day}>
                        <td>{day.label}</td>
                        <td className="an-num">
                          {num(day.api)}
                          {day.api > 0 && (
                            <span className="an-barwrap an-barwrap--inline">
                              <span
                                className="an-bar"
                                style={{
                                  width: width(
                                    day.api,
                                    Math.max(1, ...report.days.map((entry) => entry.api)),
                                  ),
                                }}
                              />
                            </span>
                          )}
                        </td>
                        <td className="an-num">{num(day.visitors)}</td>
                        <td className="an-num">{num(day.searches)}</td>
                        <td className="an-num">{num(day.departures)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="an-card">
              <h2 className="an-card__title">Anfragen je Route</h2>
              {report.routes.length === 0 ? (
                <p className="an-empty">Noch keine Daten.</p>
              ) : (
                <table className="an-table">
                  <thead>
                    <tr>
                      <th scope="col">Route</th>
                      <th scope="col" className="an-num">
                        Aufrufe
                      </th>
                      <th scope="col" aria-label="Verlauf" />
                      <th scope="col" className="an-num">
                        Fehler
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.routes.map((route) => (
                      <tr key={route.key}>
                        <td>
                          {route.label}
                          <span className="an-muted"> · {route.key}</span>
                        </td>
                        <td className="an-num">{num(route.count)}</td>
                        <td>
                          <span className="an-barwrap">
                            <span
                              className="an-bar"
                              style={{
                                width: width(
                                  route.count,
                                  Math.max(1, ...report.routes.map((entry) => entry.count)),
                                ),
                              }}
                            />
                          </span>
                        </td>
                        <td className="an-num">{num(route.errors)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="an-card">
              <h2 className="an-card__title">Häufigste Haltestellen</h2>
              <p className="an-card__hint">App-Nutzung, ohne Landing Page</p>
              {report.stops.length === 0 ? (
                <p className="an-empty">Noch keine Daten.</p>
              ) : (
                <table className="an-table">
                  <thead>
                    <tr>
                      <th scope="col">Haltestelle</th>
                      <th scope="col" className="an-num">
                        Aufrufe
                      </th>
                      <th scope="col" aria-label="Verlauf" />
                    </tr>
                  </thead>
                  <tbody>
                    {report.stops.map((stop) => (
                      <tr key={stop.key}>
                        <td title={stop.key}>{stop.label}</td>
                        <td className="an-num">{num(stop.count)}</td>
                        <td>
                          <span className="an-barwrap">
                            <span
                              className="an-bar"
                              style={{
                                width: width(
                                  stop.count,
                                  Math.max(1, ...report.stops.map((entry) => entry.count)),
                                ),
                              }}
                            />
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="an-card">
              <h2 className="an-card__title">Landing Page</h2>
              <p className="an-card__hint">
                Demo-Linie, Ring und Ticker · {num(report.landing.requests)}{" "}
                API-Aufrufe ({num(report.landing.connections)} Verbindungen,{" "}
                {num(report.landing.departures)} Abfahrten)
              </p>
              {report.landing.stops.length === 0 ? (
                <p className="an-empty">Noch keine Daten.</p>
              ) : (
                <>
                  <table className="an-table">
                    <thead>
                      <tr>
                        <th scope="col">Haltestelle</th>
                        <th scope="col" className="an-num">
                          Aufrufe
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.landing.stops.map((stop) => (
                        <tr key={stop.key}>
                          <td title={stop.key}>{stop.label}</td>
                          <td className="an-num">{num(stop.count)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {report.landing.pairs.length > 0 && (
                    <ul className="an-list" style={{ marginTop: "0.75rem" }}>
                      {report.landing.pairs.map((pair) => (
                        <li key={pair.key}>
                          <span>{pair.label}</span>
                          <span className="an-list__count">{num(pair.count)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </section>

            <section className="an-card">
              <h2 className="an-card__title">Häufigste Verbindungen</h2>
              <p className="an-card__hint">App-Nutzung, ohne Landing Page</p>
              {report.pairs.length === 0 ? (
                <p className="an-empty">Noch keine Daten.</p>
              ) : (
                <ul className="an-list">
                  {report.pairs.map((pair) => (
                    <li key={pair.key}>
                      <span>{pair.label}</span>
                      <span className="an-list__count">{num(pair.count)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="an-grid">
            <section className="an-card">
              <h2 className="an-card__title">Verhalten</h2>
              <p className="an-card__hint">Von der Suche bis zur Ankunft</p>
              {report.totals.searches === 0 &&
              report.totals.companionsStarted === 0 ? (
                <p className="an-empty">Noch keine Daten.</p>
              ) : (
                <>
                  <table className="an-table">
                    <tbody>
                      <tr>
                        <th scope="row">Verbindungssuchen</th>
                        <td className="an-num">{num(report.totals.searches)}</td>
                        <td className="an-muted" />
                      </tr>
                      <tr>
                        <th scope="row">Fahrtbegleiter gestartet</th>
                        <td className="an-num">{num(report.totals.companionsStarted)}</td>
                        <td className="an-muted">
                          {shareOf(
                            report.totals.companionsStarted,
                            report.totals.searches,
                          )}
                        </td>
                      </tr>
                      <tr>
                        <th scope="row">… angekommen</th>
                        <td className="an-num">{num(report.totals.companionsFinished)}</td>
                        <td className="an-muted">
                          {shareOf(
                            report.totals.companionsFinished,
                            report.totals.companionsStarted,
                          )}
                        </td>
                      </tr>
                      <tr>
                        <th scope="row">… abgebrochen</th>
                        <td className="an-num">{num(report.totals.companionsCancelled)}</td>
                        <td className="an-muted">
                          {shareOf(
                            report.totals.companionsCancelled,
                            report.totals.companionsStarted,
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="an-note">
                    Suchen je Tagesbesucher:{" "}
                    {perVisitor(report.totals.searches, report.totals.visitors)}.
                    Prozent: Starts bezogen auf Suchen, Ankunft und Abbruch auf
                    gestartete Begleiter.
                  </p>
                </>
              )}
            </section>

            <section className="an-card">
              <h2 className="an-card__title">Nach Wochentag und Stunde</h2>
              <Heatmap slots={report.slots} />
              <h3 className="an-subtitle">Sprachen</h3>
              {report.locales.length === 0 ? (
                <p className="an-empty">Noch keine Daten.</p>
              ) : (
                <ul className="an-list">
                  {report.locales.map((locale) => (
                    <li key={locale.key}>
                      <span>{locale.label}</span>
                      <span className="an-list__count">{num(locale.count)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      <footer className="an-footer">
        <p>
          Gespeichert werden nur Tageszähler: welche Routen aufgerufen wurden,
          welche Haltestellen gefragt waren, die Sprache und Ereignisse des
          Fahrtbegleiters. Keine IP-Adresse, keine Browserkennung, kein Cookie,
          kein Suchtext, kein Protokoll einzelner Aufrufe. Suchfilter werden
          nicht erhoben.
        </p>
        <p>
          Wie viele Leute da waren, wird nur grob geschätzt: Aus einem
          Zufallswert, der jeden Tag neu ist, entsteht ein Code, aus dem sich
          niemand zurückrechnen lässt. Der Zufallswert wird nach zwei Tagen
          gelöscht, die Zähler nach 90 Tagen.
        </p>
        <p>
          Nicht gezählt: Aufrufe, die der Zwischenspeicher beantwortet, und
          Seiten, die keine Daten abrufen. Der Abruf der Fahrzeugpositionen
          (alle 30 Sekunden) zählt mit, erscheint aber nicht im Raster nach
          Wochentag und Stunde. Aufrufe der Landing Page (Demo-Linie, Ring,
          Ticker) stecken in den Gesamtzahlen, bei Haltestellen und
          Verbindungen stehen sie getrennt.
        </p>
      </footer>
    </main>
  );
}

function Heatmap({ slots }: { slots: Report["slots"] }) {
  if (slots.length === 0) {
    return <p className="an-empty">Noch keine Daten.</p>;
  }
  const heat: number[][] = WEEKDAY_SHORT.map(() => Array.from({ length: 24 }, () => 0));
  for (const slot of slots) {
    const row = heat[slot.weekday];
    if (row) row[slot.hour] = slot.count;
  }
  const max = Math.max(1, ...slots.map((slot) => slot.count));
  return (
    <div className="an-heat" role="img" aria-label="Nutzung nach Wochentag und Stunde">
      <span />
      {Array.from({ length: 24 }, (_, hour) => (
        <span className="an-heat__hour" key={`hour-${hour}`}>
          {hour % 3 === 0 ? hour : ""}
        </span>
      ))}
      {WEEKDAY_SHORT.map((label, weekday) => (
        <Fragment key={label}>
          <span className="an-heat__day">{label}</span>
          {Array.from({ length: 24 }, (_, hour) => {
            const count = heat[weekday]?.[hour] ?? 0;
            return (
              <span
                key={`${label}-${hour}`}
                className="an-heat__cell"
                title={`${label} ${String(hour).padStart(2, "0")}:00 — ${num(count)}`}
                style={{ opacity: count === 0 ? 0.07 : 0.2 + 0.8 * (count / max) }}
              />
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}
