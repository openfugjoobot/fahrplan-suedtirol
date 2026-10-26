"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { applyStoredTheme } from "@/components/shell/theme";

/**
 * Stellt die gespeicherte Darstellung nach jeder Navigation wieder her.
 *
 * Das Inline-Skript im `<head>` laeuft nur beim ersten Aufbau des Dokuments.
 * Wechselt man clientseitig die Seite — etwa ueber die Sprachlinks der Landing
 * Page —, rendert React das `<html>`-Element neu; dabei geht `data-theme`
 * verloren und die Seite faellt auf die hellen Standardwerte zurueck. Der
 * Effekt hier haengt am Pfad und setzt die Wahl erneut.
 */
function ThemeWaechter() {
  const pfad = usePathname();
  useEffect(() => {
    applyStoredTheme();
  }, [pfad]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <ThemeWaechter />
      {children}
    </QueryClientProvider>
  );
}
