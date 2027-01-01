"use client";

import { useT } from "#use-t";
import { Icon } from "@/components/ui/icons";
import styles from "./search-button.module.css";

/** What the box listens to. It is one box around all pages, and its buttons stand in the menu and in the bar. */
export const OPEN_SEARCH = "open-search";

const open = () => window.dispatchEvent(new Event(OPEN_SEARCH));

/** In the bar of a phone or tablet. Not there on a page without the box, such as the first choice of a password. */
export function SearchButton() {
  const t = useT();
  return (
    <button type="button" data-opens-search className={styles.inBar} onClick={open} aria-label={t("Cari", "Search")}>
      <Icon name="search" size={24} />
    </button>
  );
}

/** At the top of the menu of a desktop, with the keys that do the same. */
export function MenuSearch({ mac }: { mac: boolean }) {
  const t = useT();
  return (
    <button type="button" className={styles.inMenu} onClick={open} aria-keyshortcuts={mac ? "Meta+K" : "Control+K"}>
      <Icon name="search" size={20} />
      <span>{t("Cari", "Search")}</span>
      <kbd aria-hidden>{mac ? "⌘" : "Ctrl"}</kbd>
      <kbd aria-hidden>K</kbd>
    </button>
  );
}
