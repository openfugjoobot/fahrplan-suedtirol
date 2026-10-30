import { TimetableApp } from "@/components/TimetableApp";

/**
 * Eine Seite fuer alle Sprachen. Die Sprache kommt aus dem URL-Segment und
 * liegt bereits im Provider (siehe `layout.tsx`).
 */
export default function Page() {
  return <TimetableApp />;
}
