/**
 * Kopf einer Landing-Sektion.
 *
 * Die Nummer steht in der Randspalte der Haarlinie, darunter Rubrik, Titel und
 * Vorspann. Alle Sektionen benutzen denselben Kopf — vorher hatte die Haelfte
 * ein Eyebrow und die andere nicht, und die Seite las sich als Stapel.
 */
interface Props {
  /** "01" … "07": Position auf dem Blatt, keine Ueberschrift. */
  nummer: string;
  rubrik: string;
  titel: string;
  /** Ein Satz, der den Titel traegt — nicht wiederholt, was er sagt. */
  lead?: string;
}

export function SectionHead({ nummer, rubrik, titel, lead }: Props) {
  return (
    <header className="fp-sechead">
      <p className="fp-sechead__index">
        <span className="fp-sechead__num">{nummer}</span>
        <span className="fp-sechead__rule" aria-hidden="true" />
        <span className="fp-sechead__label">{rubrik}</span>
      </p>
      <h2 className="fp-sechead__title">{titel}</h2>
      {lead ? <p className="fp-sechead__lead">{lead}</p> : null}
    </header>
  );
}
