"use client";

import { MessageList } from "@/components/messages/MessageList";
import { SheetStage } from "@/components/ui/useSheetPresence";

/**
 * Die Meldungen als Überlagerung über der Karte.
 *
 * Stand vorher als JSX-Block in `TimetableApp`, samt der Begründung für die
 * beiden Ebenen: feste Ebene `z-40` (über der Kartenbedienung, unter Popovern
 * und Menüs) und auf dem Desktop erst unter der Kopfzeile — stand sie im
 * normalen Fluss, lag ihr Schließen-Knopf unter dem `z-30`-Header und die
 * Liste war nicht schließbar (gemessen 28.11.).
 */
export function MessagesOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-40 md:top-[var(--bar-height)]">
      {/* Ein-/Austritt wie bei Liste und Detail; `SheetStage` hält den letzten
          Inhalt kurz im Baum, damit `fp-sheet-out` läuft. */}
      <SheetStage offen={open}>
        {({ state }) =>
          state && (
            <div data-sheet-state={state}>
              <MessageList onClose={onClose} />
            </div>
          )
        }
      </SheetStage>
    </div>
  );
}
