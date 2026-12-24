/**
 * Kopf einer Landing-Sektion.
 *
 * Die Nummer steht als Randindex an der Haarlinie, darunter Titel und
 * Vorspann. Kein Eyebrow: die Überschrift trägt sich selbst, das Etikett
 * darüber war nur eine zweite, kleinere Überschrift.
 */
interface Props {
  /** "01" … "06": Position auf dem Blatt, keine Überschrift. */
  nummer: string;
  titel: string;
  /** Ein Satz, der den Titel trägt — nicht wiederholt, was er sagt. */
  lead?: string;
}

export function SectionHead({ nummer, titel, lead }: Props) {
  return (
    <header className="fp-sechead">
      <p className="fp-sechead__index">
        <span className="fp-sechead__num">{nummer}</span>
        <span className="fp-sechead__rule" aria-hidden="true" />
      </p>
      <h2 className="fp-sechead__title">{titel}</h2>
      {lead ? <p className="fp-sechead__lead">{lead}</p> : null}
    </header>
  );
}
