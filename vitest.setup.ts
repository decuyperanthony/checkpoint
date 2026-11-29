import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Testing Library only unmounts automatically when Vitest globals are enabled.
afterEach(cleanup);

// Browser APIs jsdom lacks, as a browser with no motion preference answers them. A test that
// cares replaces them (see the Shuffle test).
window.matchMedia = (query) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => undefined,
  removeListener: () => undefined,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  dispatchEvent: () => false,
});
Element.prototype.animate = vi.fn<Element["animate"]>();
