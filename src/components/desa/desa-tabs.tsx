"use client";

import { useT } from "#use-t";
import { both, type Text } from "@/lib/language";
import clsx from "clsx";
import Link, { useLinkStatus } from "next/link";
import { useRef } from "react";
import { Icon, type IconName } from "@/components/ui/icons";
import { useCarriedPlace } from "./use-carried-place";
import { routes } from "@/lib/routes";
import styles from "./desa-tabs.module.css";

const TABS = [
  { key: "papan", label: both("Papan", "Board"), icon: "chart-column", route: routes.desaStatus },
  { key: "laporan", label: both("Laporan", "Report"), icon: "file-text", route: routes.desaReport },
] as const satisfies { key: string; label: Text; icon: IconName; route: (month: string, desa?: string) => string }[];

/** Says that this tab was chosen and its page is on the way. */
function Going() {
  const { pending } = useLinkStatus();
  return pending && <span hidden data-going />;
}

/** The two desa pages of one month. For the green ground. `desa` is the slug admin chose. */
export function DesaTabs({ current, month, desa }: { current: (typeof TABS)[number]["key"]; month: string; desa?: string }) {
  const t = useT();
  const mark = useRef<HTMLSpanElement>(null);
  useCarriedPlace(mark);
  return (
    <nav aria-label={t("Halaman desa", "Desa pages")} className={clsx("phone-only", styles.tabs)} data-current={current}>
      <span ref={mark} className={styles.mark} aria-hidden />
      {TABS.map((tab) => (
        <Link
          key={tab.key}
          href={tab.route(month, desa)}
          data-nav={tab.key === "laporan" ? "forward" : "back"}
          className={clsx(styles.tab, tab.key === current && styles.current)}
          aria-current={tab.key === current ? "page" : undefined}
        >
          <Icon name={tab.icon} size={20} />
          {t(tab.label)}
          <Going />
        </Link>
      ))}
    </nav>
  );
}
