import "@testing-library/jest-dom/vitest";

/**
 * jsdom kennt keinen ResizeObserver. Komponenten, die ihre Überläufe messen
 * (Etappenkette, Suchmaske), brauchen ihn aber — ohne Stub stürzt der Render ab.
 */
if (!("ResizeObserver" in globalThis)) {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
}
