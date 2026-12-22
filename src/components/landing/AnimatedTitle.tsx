import { Fragment, type CSSProperties } from "react";

/**
 * Die Headline Wort fuer Wort.
 *
 * Ohne JavaScript vollstaendig sichtbar: die Woerter stehen im Markup, die
 * Staffelung kommt allein aus CSS (`--i` als Verzoegerung). „Bewegung
 * reduzieren" schaltet die Animation ab, nicht den Text.
 */
export function AnimatedTitle({ text }: { text: string }) {
  const woerter = text.split(" ");
  return (
    <h1 className="fp-landing__title fp-title">
      {woerter.map((wort, i) => (
        <Fragment key={`${wort}-${i}`}>
          <span
            className="fp-title__word"
            data-word
            style={{ "--i": i } as CSSProperties}
          >
            {wort}
          </span>
          {i < woerter.length - 1 ? " " : null}
        </Fragment>
      ))}
    </h1>
  );
}
