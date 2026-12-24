/**
 * Die Headline steht als Satz da — keine Wort-für-Wort-Staffelung.
 *
 * Bewegung trägt hier die Marke über der Tafel (Route und Fahrzeugpunkt);
 * eine zweite, immer gleiche Einblendung auf jedem Landing-Hero war nur
 * Effekt. Der Text bleibt vollständig im Markup, auch ohne JavaScript.
 */
export function LandingTitle({ text }: { text: string }) {
  return <h1 className="fp-landing__title">{text}</h1>;
}
