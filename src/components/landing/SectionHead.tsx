/**
 * Kopf einer Landing-Sektion.
 * Titel und Vorspann. Kein Eyebrow und keine Nummer: die Überschrift trägt
 * sich selbst, das Etikett darüber war nur eine zweite, kleinere Überschrift.
 */
interface Props {
  titel: string;
  /** Ein Satz, der den Titel trägt — nicht wiederholt, was er sagt. */
  lead?: string;
}

export function SectionHead({ titel, lead }: Props) {
  return (
    <header className="fp-sechead">
      <h2 className="fp-sechead__title">{titel}</h2>
      {lead ? <p className="fp-sechead__lead">{lead}</p> : null}
    </header>
  );
}
