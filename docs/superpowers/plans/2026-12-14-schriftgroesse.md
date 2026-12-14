# Schriftgröße (Klein / Normal / Groß) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein Einstellungsschalter Klein/Normal/Groß, der die gesamte Fahrplan-Oberfläche skaliert.

**Architecture:** Ein `data-text-size`-Attribut am `<html>` setzt die Wurzel-Schriftgröße. Weil alle Text- und Abstandsgrößen rem-basiert sind, skaliert die ganze Oberfläche mit (wie ein sanfter Zoom). Ein Inline-Boot-Skript setzt die gespeicherte Stufe vor dem ersten Bild — dasselbe Muster wie beim Theme.

**Tech Stack:** Next.js 15 App Router, React 19, Tailwind v4, Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-14-schriftgroesse-design.md`

## Global Constraints

- Farben nur über Tokens (`src/styles/tokens.css`); keine Rohfarben in Komponenten.
- Icons nur über `components/ui/Icon` mit vorhandenen Namen (`lucide.ts`); **kein** neues Icon.
- Neue Persistenz unter `sta-mbk:*` (AGENTS.md). Kein Umbenennen bestehender Keys.
- Deutsch als Kommentarsprache, Commit-Stil `type(scope): summary` ohne Umlaute im Subject.
- Vor jedem Commit: `npm run typecheck && npm run lint && npm test` grün.

## Review Focus

- **localStorage fehlt / privater Modus:** Boot-Skript und Anwendung dürfen nicht werfen; es gilt `normal`. (Test in Task 1.)
- **Ungültiger gespeicherter Wert** (`"riesig"`, `null`): fällt auf `normal` zurück, ohne die Oberfläche zu verändern. (Test in Task 1.)
- **404-Seite** wird im Browser gerendert, das Kopf-Skript läuft dort nicht: sie wendet die Stufe selbst an, sonst steht sie auf `normal`, während der Rest skaliert. (Task 1, `not-found.tsx`.)
- **Erster Besuch ohne Key:** keine Regel greift, Wurzel bleibt 16 px — kein sichtbarer Sprung, keine Regression. (Task 1, CSS ohne `normal`-Regel.)
- **Doppelter Zustand:** Menü-State und `dataset` müssen synchron bleiben, auch nach erneutem Öffnen des Menüs. (Test in Task 2.)

---

### Task 1: Textgröße-Modul, Wurzel-CSS, Boot und 404

**Files:**
- Create: `src/components/shell/textSize.ts`
- Create: `src/components/shell/__tests__/textSize.test.ts`
- Modify: `src/styles/tokens.css` (Zeile mit `--text-md`)
- Modify: `src/app/globals.css` (bei der `html, body`-Regel)
- Modify: `src/app/[locale]/layout.tsx` (`<head>`)
- Modify: `src/app/[locale]/not-found.tsx` (`useLayoutEffect`)

**Interfaces:**
- Produces:
  - `type TextSize = "small" | "normal" | "large"`
  - `const TEXT_SIZE_KEY = "sta-mbk:text-size"`
  - `const TEXT_SIZE_ORDER: TextSize[]`
  - `function isTextSize(value: unknown): value is TextSize`
  - `function applyTextSize(size: TextSize): void` — setzt `document.documentElement.dataset.textSize`
  - `function applyStoredTextSize(): void` — liest `TEXT_SIZE_KEY`, Default `normal`
  - `const TEXT_SIZE_BOOT_SCRIPT: string`

- [ ] **Step 1: Failing test schreiben**

```ts
// src/components/shell/__tests__/textSize.test.ts
import { beforeEach, describe, expect, it } from "vitest";
import { TEXT_SIZE_KEY, applyStoredTextSize, applyTextSize } from "../textSize";

describe("textSize", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.textSize;
  });

  it("setzt die Stufe am <html>", () => {
    applyTextSize("large");
    expect(document.documentElement.dataset.textSize).toBe("large");
  });

  it("wendet die gespeicherte Stufe an", () => {
    window.localStorage.setItem(TEXT_SIZE_KEY, "small");
    applyStoredTextSize();
    expect(document.documentElement.dataset.textSize).toBe("small");
  });

  it("faellt ohne gueltige Wahl auf normal zurueck", () => {
    window.localStorage.setItem(TEXT_SIZE_KEY, "riesig");
    applyStoredTextSize();
    expect(document.documentElement.dataset.textSize).toBe("normal");
  });
});
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag bestätigen**

Run: `npx vitest run src/components/shell/__tests__/textSize.test.ts`
Expected: FAIL — Modul `../textSize` existiert nicht.

- [ ] **Step 3: `src/components/shell/textSize.ts` schreiben**

Exporte wie im Interfaces-Block. `applyTextSize` prüft `typeof document`, `applyStoredTextSize` liest in `try/catch` und fällt auf `normal` zurück. `TEXT_SIZE_BOOT_SCRIPT` ist ein IIFE-String (Vorlage wie `THEME_BOOT_SCRIPT` in `theme.ts`): liest `TEXT_SIZE_KEY`, akzeptiert nur die drei Werte, setzt sonst `normal`, alles in `try/catch`.

- [ ] **Step 4: Test laufen lassen, Erfolg bestätigen**

Run: `npx vitest run src/components/shell/__tests__/textSize.test.ts`
Expected: PASS (3 Tests).

- [ ] **Step 5: Wurzel-CSS ergänzen**

In `src/styles/tokens.css` `--text-md: 15px` → `--text-md: 0.9375rem` (skaliert dann mit; bei 16 px Wurzel unverändert 15 px).

In `src/app/globals.css` direkt nach der `html, body`-Regel:

```css
/*
  Schriftgroesse der ganzen Oberflaeche. Alle Text- und Abstandsmasse sind
  rem-basiert; ein anderer Wurzelwert skaliert sie mit (sanfter Zoom). Normal
  ist der Browser-Standard (16 px) — dafuer braucht es keine Regel.
*/
html[data-text-size="small"] {
  font-size: 87.5%;
}
html[data-text-size="large"] {
  font-size: 112.5%;
}
```

- [ ] **Step 6: Boot-Skript und 404 verdrahten**

In `src/app/[locale]/layout.tsx` neben `THEME_BOOT_SCRIPT` im `<head>` ein zweites Inline-Skript mit `TEXT_SIZE_BOOT_SCRIPT` (Import aus `@/components/shell/textSize`), damit die Stufe vor dem ersten Bild steht.

In `src/app/[locale]/not-found.tsx` im `useLayoutEffect` zusätzlich `applyStoredTextSize()` aufrufen (die Seite rendert im Browser; das Kopf-Skript läuft dort nicht).

- [ ] **Step 7: Volle Gates**

Run: `npm run typecheck && npm run lint && npm test`
Expected: alle grün.

- [ ] **Step 8: Commit**

```bash
git add src/components/shell/textSize.ts src/components/shell/__tests__/textSize.test.ts src/styles/tokens.css src/app/globals.css "src/app/[locale]/layout.tsx" "src/app/[locale]/not-found.tsx"
git commit -m "feat(shell): Schriftgroesse am Wurzelelement (Klein/Normal/Gross)"
```

---

### Task 2: Einstellungsmenü „Schriftgröße" + Übersetzungen

**Files:**
- Modify: `src/components/shell/AppShell.tsx`
- Modify: `src/i18n/messages/de.ts`, `src/i18n/messages/it.ts`, `src/i18n/messages/en.ts`
- Test: `src/components/shell/__tests__/AppShell.test.tsx`

**Interfaces:**
- Consumes: `TextSize`, `TEXT_SIZE_KEY`, `TEXT_SIZE_ORDER`, `applyTextSize`, `isTextSize` aus Task 1.
- Produces: nichts, das spätere Tasks brauchen.

- [ ] **Step 1: Failing test schreiben**

In `src/components/shell/__tests__/AppShell.test.tsx` (Muster der bestehenden Tests; `withI18n` = Deutsch):

```ts
test("Schriftgroesse waehlbar und gespeichert", async () => {
  window.localStorage.clear();
  delete document.documentElement.dataset.textSize;
  render(
    withI18n(
      <AppShell messagesOpen={false} onMessagesToggle={() => {}} layer="standard"
        onLayerChange={() => {}} map={<div />} bearing={0} onBearingReset={() => {}}>
        Panel
      </AppShell>,
    ),
  );
  await userEvent.click(screen.getByRole("button", { name: "Einstellungen" }));
  await userEvent.click(screen.getByRole("menuitem", { name: /Schriftgröße/ }));
  await userEvent.click(screen.getByRole("menuitemradio", { name: /Groß/ }));
  expect(window.localStorage.getItem("sta-mbk:text-size")).toBe("large");
  expect(document.documentElement.dataset.textSize).toBe("large");
});
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag bestätigen**

Run: `npx vitest run src/components/shell/__tests__/AppShell.test.tsx`
Expected: FAIL — Menüeintrag „Schriftgröße" nicht gefunden.

- [ ] **Step 3: Übersetzungen ergänzen**

In allen drei Katalogen (de/it/en) dieselben vier Schlüssel (Typcheck erzwingt Vollständigkeit):
- `shell.textSize`: „Schriftgröße" / „Dimensione testo" / „Text size"
- `shell.textSizeSmall`: „Klein" / „Piccolo" / „Small"
- `shell.textSizeNormal`: „Normal" / „Normale" / „Normal"
- `shell.textSizeLarge`: „Groß" / „Grande" / „Large"

- [ ] **Step 4: AppShell erweitern**

In `src/components/shell/AppShell.tsx`:
- Import aus `./textSize`: `TEXT_SIZE_KEY`, `TEXT_SIZE_ORDER`, `applyTextSize`, `isTextSize`, `type TextSize`.
- `SettingsSection`-Union um `"textSize"` erweitern.
- `SettingsMenuState` um `textSize: TextSize; onTextSizeChange: (size: TextSize) => void;`.
- Modulkonstante `const TEXT_SIZE_LABEL: Record<TextSize, MessageKey> = { small: "shell.textSizeSmall", normal: "shell.textSizeNormal", large: "shell.textSizeLarge" };`
- Im `SettingsMenu` in der Übersicht (Stufe 1) einen weiteren `role="menuitem"`-Knopf „Schriftgröße" direkt unter „Darstellung" (Icon `accessibility`, aktuelle Stufe rechts als `t(TEXT_SIZE_LABEL[state.textSize])`, `chevron-right`).
- In der Unterseite einen eigenen Zweig `state.section === "textSize"` rendern: `TEXT_SIZE_ORDER.map(...)` mit `role="menuitemradio"`, `aria-checked={state.textSize === id}`, Icon `accessibility`, Label `t(TEXT_SIZE_LABEL[id])`, Haken (`circle-check`) wenn gewählt; `onClick` ruft `state.onTextSizeChange(id)` und `state.toggle()`.
- In `AppShell`: `const [textSize, setTextSize] = useState<TextSize>("normal")`; ein `useEffect` liest `TEXT_SIZE_KEY`, validiert mit `isTextSize`, setzt State und `applyTextSize`; `chooseTextSize` schreibt `TEXT_SIZE_KEY`, setzt State und `applyTextSize`. Beide in das `settings`-Objekt aufnehmen.

- [ ] **Step 5: Test laufen lassen, Erfolg bestätigen**

Run: `npx vitest run src/components/shell/__tests__/AppShell.test.tsx`
Expected: PASS.

- [ ] **Step 6: Volle Gates**

Run: `npm run typecheck && npm run lint && npm test`
Expected: alle grün (u. a. i18n-Vollständigkeit über den Typcheck).

- [ ] **Step 7: Commit**

```bash
git add src/components/shell/AppShell.tsx src/components/shell/__tests__/AppShell.test.tsx src/i18n/messages/de.ts src/i18n/messages/it.ts src/i18n/messages/en.ts
git commit -m "feat(shell): Schriftgroesse in den Einstellungen waehlbar"
```
