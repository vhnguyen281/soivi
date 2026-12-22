"use client";

import { useSyncExternalStore } from "react";

import { THEME_KEY, type Theme } from "@/lib/theme";

const SUN =
  "M12 3v2M12 19v2M5 5l1.4 1.4M17.6 17.6 19 19M3 12h2M19 12h2M5 19l1.4-1.4M17.6 6.4 19 5M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z";
const MOON = "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z";

// The theme lives on <html data-theme>, set by the head script (and by the device setting while no choice is stored).
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
const current = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");
const onServer = (): Theme | null => null;

/** Light/dark switch: flips <html data-theme> and remembers the choice. */
export function ThemeToggle({ toLight, toDark }: { toLight: string; toDark: string }) {
  const theme = useSyncExternalStore<Theme | null>(subscribe, current, onServer);

  const flip = () => {
    const next: Theme = theme === "light" ? "dark" : "light";
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // private mode: the choice lasts for this page only
    }
    document.documentElement.dataset.theme = next;
  };

  const label = theme === "light" ? toDark : toLight;
  return (
    <button
      type="button"
      onClick={flip}
      aria-label={label}
      title={label}
      className="sv-pill !px-3"
      disabled={theme === null}
    >
      <svg
        width={18}
        height={18}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={theme === "light" ? MOON : SUN} />
      </svg>
    </button>
  );
}
