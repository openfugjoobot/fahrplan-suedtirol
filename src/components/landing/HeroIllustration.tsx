/**
 * Die alte Route-Illustration als Hero-Bild: Berge, drei Halte, Bus, Bahn,
 * Seilbahn und ein Punkt, der die Linie abfährt.
 *
 * Die Bewegung läuft als CSS-Animation beim Laden; „Bewegung reduzieren“
 * schaltet sie ab und zeigt die Zeichnung vollständig. Kein Beobachter, kein
 * Zustand: Das Bild ist da, auch bevor JavaScript irgendetwas tut.
 */
export function HeroIllustration() {
  return (
    <div aria-hidden="true" className="fp-landing__illo">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 0 552 400" fill="none" className="fp-landing__illoSvg">
        <g className="fp-illo__mtn">
          <path className="fp-illo__mtn1" d="M-20 400 V290 L96 196 L188 284 L286 180 L392 286 L470 220 L532 278 V400 Z" fill="var(--brand-soft)" opacity="0.9"/>
          <path className="fp-illo__mtn2" d="M-20 400 V348 L120 262 L232 356 L344 258 L452 352 L532 310 V400 Z" fill="var(--brand-faded)" opacity="0.85"/>
        </g>
        <g className="fp-illo__line">
          <path className="fp-illo__route" d="M56 230 L152 130 L208 180 L300 82 L352 138 L456 230" stroke="var(--brand)" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" opacity="0.97"/>
          <g className="fp-illo__stop" data-dir="l">
            <circle cx="152" cy="130" r="26" fill="var(--brand)"/>
            <circle cx="152" cy="130" r="11" fill="var(--surface)"/>
          </g>
          <g className="fp-illo__stop" data-dir="t">
            <circle cx="300" cy="82" r="29" fill="var(--brand)"/>
            <circle cx="300" cy="82" r="12" fill="var(--surface)"/>
          </g>
          <g className="fp-illo__stop" data-dir="r">
            <circle cx="352" cy="138" r="24" fill="var(--brand)"/>
            <circle cx="352" cy="138" r="10" fill="var(--surface)"/>
          </g>
        </g>
        <g className="fp-illo__vehicles" fill="none" stroke="var(--brand)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <g className="fp-illo__bus" transform="translate(84, 210) scale(4.5)">
            <path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>
          </g>
          <g className="fp-illo__cable" transform="translate(208, 210) scale(4.5)">
            <path d="M8 3.1V7a4 4 0 0 0 8 0V3.1"/><path d="m9 15-1-1"/><path d="m15 15 1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z"/><path d="m8 19-2 3"/><path d="m16 19 2 3"/>
          </g>
          <g className="fp-illo__train" transform="translate(332, 210) scale(4.5)">
            <path d="M10 3h.01"/><path d="M14 2h.01"/><path d="m2 9 20-5"/><path d="M12 12V6.5"/><rect width="16" height="10" x="4" y="12" rx="3"/><path d="M9 12v5"/><path d="M15 12v5"/><path d="M4 17h16"/>
          </g>
        </g>
        {/*
          Der Punkt fährt die Route ab (CSS `offset-path`, dieselbe Linie wie
          `.fp-illo__route`) — und sieht dabei aus wie der eigene Standort in
          der App (`.user-dot`): gefüllter Kern, heller Ring, ein Ring, der
          nach außen läuft (dieselben Keyframes `fp-user-ping`).

          Der Kern ist `--brand-strong` statt `--brand`: In der App sitzt der
          Punkt auf einer hellen Karte, hier auf der 22 px breiten Brand-Linie.
          Mit `--brand` verschmölze die Mitte mit der Linie, und es bliebe ein
          weißer Ring. `--brand-strong` ist in beiden Themes der kontrastreichere
          Ton derselben Familie.
        */}
        <g
          className="fp-illo__runner"
          data-path="M56 230 L152 130 L208 180 L300 82 L352 138 L456 230"
        >
          <circle
            className="fp-illo__pulse"
            r="14"
            fill="none"
            stroke="var(--brand)"
            strokeWidth="2.6"
          />
          <circle r="14" fill="var(--brand-strong)" stroke="var(--surface)" strokeWidth="3.5" />
          <circle className="fp-illo__rim" r="16.5" fill="none" stroke="var(--brand-strong)" strokeWidth="1.6" />
        </g>
      </svg>
    </div>
  );
}
