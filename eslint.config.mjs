import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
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
