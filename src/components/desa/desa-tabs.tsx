import clsx from "clsx";
import Link from "next/link";
import { Icon, type IconName } from "@/components/ui/icons";
import { routes } from "@/lib/routes";
import styles from "./desa-tabs.module.css";

const TABS = [
  { key: "status", label: "Status", icon: "list-checks", route: routes.desaStatus },
  { key: "angka", label: "Angka", icon: "chart-column", route: routes.desaFigures },
  { key: "laporan", label: "Laporan", icon: "file-text", route: routes.desaReport },
] as const satisfies { key: string; label: string; icon: IconName; route: (month: string, desa?: string) => string }[];

/** The three desa pages of one month. For the green ground. `desa` is the slug admin chose. */
export function DesaTabs({ current, month, desa }: { current: (typeof TABS)[number]["key"]; month: string; desa?: string }) {
  return (
    <nav aria-label="Halaman desa" className={styles.tabs}>
      {TABS.map((tab) => (
        <Link
          key={tab.key}
          href={tab.route(month, desa)}
          className={clsx(styles.tab, tab.key === current && styles.current)}
          aria-current={tab.key === current ? "page" : undefined}
        >
          <Icon name={tab.icon} size={20} />
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
