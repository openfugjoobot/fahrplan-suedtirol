import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

/*
  Flat Config direkt aus `eslint-config-next` — seit Next 16 exportiert das
  Paket fertige Arrays (`core-web-vitals`, `typescript`). Vorher lief das über
  `FlatCompat` und `extends("next/core-web-vitals")`, das ist mit 16 nicht mehr
  auflösbar (die alten Einträge sind keine ESLint-Konfigurationen im alten
  Format).
*/
const eslintConfig = [
  ...nextVitals,
  ...nextTypescript,
  {
    rules: {
      /*
        Die beiden Regeln stammen aus der React-Compiler-Bereitschaft, die
        `eslint-config-next@16` mitbringt. Sie sind hier bewusst aus:

        - `react-hooks/refs` meldet 105 Stellen, darunter Kommentarzeilen und
          das absichtliche Muster `wert ?? letzterWert.current`. Das Projekt
          arbeitet an mehreren Stellen mit Refs fuer stabile Callbacks und
          „letzter bekannter Wert"; das ist kein Versehen, sondern die
          vorhandene Bauweise.
        - `react-hooks/set-state-in-effect` meldet 44 Stellen. Zustand aus
          Props, URL und Ortung im Effekt zu spiegeln ist hier das Muster
          (Suchmaske, Blattstufen, Begleiter).

        Wer den React Compiler einfuehren will, muss beides abarbeiten — dann
        gehoert es in einen eigenen Schnitt, nicht in ein Aufraeumen nebenbei.
        `react-hooks/purity` bleibt an: dort war ein echter Fund dabei
        (Zeitrechnung im Render in `NearbyDepartures`).
      */
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      // Vendored MapLibre-Worker (Kopie aus node_modules, kein Projektcode).
      "public/**",
      // Design-Sheet: eigenes Vite-Projekt, kein App-Code (tools/design-sheet).
      "tools/**",
    ],
  },
];

export default eslintConfig;
