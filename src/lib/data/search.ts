import { ITEM_ICON, type IconName } from "@/components/ui/icons";
import { formatPhone } from "@/lib/accounts/phone";
import type { Db } from "@/lib/db/types";
import { ADDED_BY_DESA, ITEM_LABEL, NOTULEN_LABEL, roleLabel, stateLabel } from "@/lib/labels";
import { both, english, indonesian, plural, type Text, type Translate } from "@/lib/language";
import { canManageAccounts, canViewDesa, type Viewer } from "@/lib/permissions";
import type { ReportState } from "@/lib/report/state";
import { routes } from "@/lib/routes";
import { excerpt, matcher, phoneDigits } from "@/lib/search/match";
import { searchPages } from "@/lib/search/pages";
import { monthLabel, type Month } from "@/lib/time";
import { listAccounts, placeName, shownUsername } from "./accounts";
import { listDesa } from "./desa-list";
import { listFaq } from "./faq";
import { listKelompok } from "./kelompok";
import { listNotulen } from "./notulen";
import { currentPeriod } from "./periods";
import { listPoints } from "./points";
import { listReportStates } from "./reports";

/** How many of one kind are shown. The rest is only counted. */
export const MAX_ROWS = 5;

export interface SearchRow {
  key: string;
  href: string;
  icon: IconName;
  name: string;
  /** What tells it apart from others with the same name. */
  detail?: string;
  /** How it stands, at the end of the line. */
  end?: string;
  /** A file, which opens beside the app. */
  file?: boolean;
}

export interface SearchGroup {
  key: "pages" | "months" | "places" | "reports" | "accounts" | "notulen" | "faq" | "points";
  name: string;
  rows: SearchRow[];
  total: number;
}

const GROUP: Record<SearchGroup["key"], Text> = {
  pages: both("Halaman", "Pages"),
  months: both("Bulan", "Months"),
  places: both("Kelompok", "Kelompok"),
  reports: both("Laporan", "Reports"),
  accounts: both("Akun", "Accounts"),
  notulen: both("Notulen", "Notulen"),
  faq: both("Tanya jawab", "Questions"),
  points: both("Poin di laporan", "Points in reports"),
};

const STATE_ICON: Partial<Record<ReportState, IconName>> = { approved: "lock", submitted: "stamp", closed: "ban", returned: "undo-2" };

/** In both languages, so a word of either finds it. */
const said = (text: Text) => `${text.id} ${text.en}`;
const monthWords = (m: Month) => `${monthLabel(m, indonesian)} ${monthLabel(m, english)}`;

/**
 * Everything this person can open that has the words of `query`, by kind. It reads through the same functions as the pages and
 * adds no rule of its own, so it never shows more than they do. The figures of a report are not searched.
 */
export async function search(db: Db, viewer: Viewer, query: string, t: Translate = indonesian, now = new Date()): Promise<SearchGroup[]> {
  const fits = matcher(query);
  const isAdmin = canManageAccounts(viewer);
  const seesDesa = canViewDesa(viewer);
  const [kelompok, desas, reports, points, notulen, faq, faqEnglish, accounts, current] = await Promise.all([
    listKelompok(db, viewer),
    seesDesa ? listDesa(db, viewer) : [],
    listReportStates(db, viewer, now),
    listPoints(db, viewer),
    listNotulen(db, viewer),
    listFaq(db),
    listFaq(db, english),
    isAdmin ? listAccounts(db, viewer) : [],
    seesDesa ? currentPeriod(db, now) : null,
  ]);
  const own = viewer.level === "kelompok" ? kelompok.find((k) => k.id === viewer.kelompokId) : undefined;
  const severalDesa = desas.length > 1;
  const desaName = (id: number) => desas.find((d) => d.id === id)?.name;
  const accountsOf = (id: number) => {
    const n = accounts.filter((a) => a.active && a.kelompokId === id).length;
    return t(`${n} akun`, plural(n, "account"));
  };
  const desaInAddress = (id: number) => (severalDesa ? desas.find((d) => d.id === id)?.slug : undefined);

  const pages = searchPages(viewer, { kelompok: own?.slug, desas, month: current?.key ?? null })
    .filter((p) => fits(said(p.name), p.also && said(p.also)))
    .map((p): SearchRow => ({ key: p.href, href: p.href, icon: p.icon, name: t(p.name), detail: p.also && !fits(said(p.name)) ? t(p.also) : undefined }));

  // For a kelompok, a month is its own report.
  const months = seesDesa
    ? [...new Map(reports.map((r) => [r.period.key, r.period])).values()]
        .filter((m) => fits(monthWords(m)))
        .map((m): SearchRow => {
          const all = reports.filter((r) => r.period.key === m.key);
          const arrived = all.filter((r) => r.state === "approved").length;
          return {
            key: m.key,
            href: isAdmin ? routes.admin.month(m.key) : routes.desaStatus(m.key),
            icon: "calendar",
            name: monthLabel(m, t),
            end: t(`${arrived} dari ${all.length} disetujui`, `${arrived} of ${all.length} approved`),
          };
        })
    : [];

  const places = seesDesa
    ? [
        ...desas
          .filter((d) => fits(d.name))
          .map((d): SearchRow => ({
            key: `desa-${d.slug}`,
            href: isAdmin ? routes.admin.oneDesa(d.slug) : routes.home,
            icon: "map-pin",
            name: d.name,
            end: t(`${kelompok.filter((k) => k.desaId === d.id).length} kelompok`, `${kelompok.filter((k) => k.desaId === d.id).length} kelompok`),
          })),
        ...kelompok
          .filter((k) => fits("kelompok", k.name, desaName(k.desaId)))
          .map((k): SearchRow => ({
            key: k.slug,
            href: isAdmin ? routes.admin.oneKelompok(k.slug) : routes.periods(k.slug),
            icon: "map-pin",
            name: k.name,
            detail: isAdmin ? `${desaName(k.desaId)}, ${accountsOf(k.id)}` : t("Laporan beberapa bulan", "Report over several months"),
          })),
      ]
    : [];

  const found = reports
    .filter((r) => fits(said(both("laporan", "report")), r.kelompok.name, monthWords(r.period)))
    .map((r): SearchRow => {
      const { slug } = r.kelompok;
      const { key } = r.period;
      const href = isAdmin
        ? routes.admin.report(slug, key)
        : own
          ? routes.report(slug, key)
          : r.state === "approved"
            ? routes.sheet(slug, key)
            : routes.desaStatus(key, desaInAddress(r.kelompok.desaId));
      return {
        key: `${slug}-${key}`,
        href,
        icon: STATE_ICON[r.state] ?? "pencil-line",
        name: own ? monthLabel(r.period, t) : `${r.kelompok.name}, ${monthLabel(r.period, t)}`,
        end: t(stateLabel(r)),
      };
    });

  const digits = phoneDigits(query);
  const people = accounts
    .map((a) => ({ a, place: placeName(a), byPhone: digits !== null && a.phone !== null && a.phone.includes(digits) }))
    .filter(({ a, place, byPhone }) => byPhone || fits(said(both("akun", "account")), a.name, roleLabel(a, place), shownUsername(a.username)))
    .toSorted((a, b) => Number(b.a.active) - Number(a.a.active))
    .map(({ a, place, byPhone }): SearchRow => ({
      key: `account-${a.id}`,
      href: routes.admin.account(a.id),
      icon: "account",
      name: a.name,
      detail: roleLabel(a, place, t),
      end: !a.active ? t("Sudah dikeluarkan", "Removed") : a.blockedAt ? t("Diblokir", "Blocked") : byPhone && a.phone ? formatPhone(a.phone) : shownUsername(a.username),
    }));

  const minutes = notulen
    .filter((n) => fits(said(both("notulen", "minutes")), n.title, said(NOTULEN_LABEL[n.type]), monthWords(n), severalDesa ? n.desa : null))
    .map((n): SearchRow => ({
      key: `notulen-${n.id}`,
      href: routes.notulenFile(n.id),
      icon: "file-text",
      name: n.title,
      detail: `${severalDesa ? `${n.desa}, ` : ""}${t(NOTULEN_LABEL[n.type])}, ${monthLabel(n, t)}`,
      end: n.visibility === "desa" ? t("Hanya desa", "Desa only") : undefined,
      file: true,
    }));

  const questions = faq.flatMap((id, i) => {
    const en = faqEnglish[i] ?? id;
    const inQuestion = fits(id.question, en.question);
    if (!inQuestion && !fits(id.question, en.question, id.answer, en.answer)) return [];
    const shown = t.lang === "en" ? en : id;
    return [{ inQuestion, row: { key: `faq-${id.id}`, href: routes.faqQuestion(id.id), icon: "circle-question", name: shown.question, detail: excerpt(shown.answer, query) } satisfies SearchRow }];
  });
  const answers: SearchRow[] = questions.toSorted((a, b) => Number(b.inQuestion) - Number(a.inQuestion)).map((q) => q.row);

  const fitting = Map.groupBy(points.filter((p) => fits(p.text)), (p) => p.reportId);
  const inReports = reports.flatMap((r) =>
    (r.id === null ? [] : (fitting.get(r.id) ?? [])).map((p): SearchRow => {
      const { slug } = r.kelompok;
      const { key } = r.period;
      const where = `${t(ITEM_LABEL[p.section])}, ${own ? "" : `${r.kelompok.name}, `}${monthLabel(r.period, t)}`;
      return {
        key: `point-${p.key}`,
        href: p.added ? routes.desaReport(key, desaInAddress(r.kelompok.desaId)) : isAdmin ? routes.admin.report(slug, key) : own ? routes.report(slug, key) : routes.sheet(slug, key),
        icon: ITEM_ICON[p.section],
        name: excerpt(p.text, query, 90),
        detail: p.added ? `${where}, ${ADDED_BY_DESA}` : where,
      };
    }),
  );

  const all: [SearchGroup["key"], SearchRow[]][] = [["pages", pages], ["months", months], ["places", places], ["reports", found], ["accounts", people], ["notulen", minutes], ["faq", answers], ["points", inReports]];
  return all.filter(([, rows]) => rows.length > 0).map(([key, rows]) => ({ key, name: t(key === "places" && rows.some((r) => r.key.startsWith("desa-")) ? both("Desa dan kelompok", "Desa and kelompok") : GROUP[key]), rows: rows.slice(0, MAX_ROWS), total: rows.length }));
}
