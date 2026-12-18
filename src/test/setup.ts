import "@testing-library/jest-dom";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// L1-RESET: the PC's read/folder state lives in a page-wide store (read mail stays read); each test starts clean.
import { beforeEach } from "vitest";
import { useReadStore } from "@/pc/readStore";
beforeEach(() => useReadStore.getState().reset());
