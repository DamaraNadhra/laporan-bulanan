"use client";

import { useT } from "#use-t";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { heading } from "@/components/ui/direction";
import { TextArea } from "@/components/ui/field";
import { Icon } from "@/components/ui/icons";
import { Notice } from "@/components/ui/notice";
import { RequiredMark, RequiredNote } from "@/components/ui/required";
import { Sheet } from "@/components/ui/sheet";
import { Warning } from "@/components/ui/warning";
import type { Addition } from "@/lib/data/desa-additions";
import { ITEM_LABEL } from "@/lib/labels";
import { both, type Text } from "@/lib/language";
import { ADDITION_SECTIONS, MAX_BULLET_LENGTH, type AdditionSection } from "@/lib/report/types";
import { formatDateTime, SYDNEY } from "@/lib/time";
import { addPointAction, changePointAction, removePointAction } from "./actions";
import styles from "./add-points.module.css";

type Point = Addition & { kelompok: string };

/** One of a few short words, chosen with a tap. */
function Chips<T extends string | number>({
  label,
  name,
  value,
  choices,
  onChange,
  missing,
  hint,
}: {
  label: string;
  name: string;
  value: T | null;
  choices: { value: T; label: string }[];
  onChange: (value: T) => void;
  /** What to say when nothing was chosen, or null. */
  missing: string | null;
  hint?: string;
}) {
  return (
    <fieldset className={styles.group} data-missing={missing !== null || undefined}>
      <legend>
        {label}
        <RequiredMark spoken />
      </legend>
      <div className={styles.chips}>
        {choices.map((c) => (
          <label key={c.value} className={styles.chip}>
            <input type="radio" name={name} checked={value === c.value} onChange={() => onChange(c.value)} />
            {c.label}
          </label>
        ))}
      </div>
      {missing ? <p className={styles.missing}>{missing}</p> : hint && <p className={styles.hint}>{hint}</p>}
    </fieldset>
  );
}

/**
 * "Tambah dari musyawarah": what a kelompok only thought of after its report was approved. The panel also lists what was
 * added before, where whoever added it corrects or removes it. What is typed stays when the panel closes.
 */
export function AddPoints({ month, kelompok, added, tone }: { month: string; tone: "ondark" | "outline"; /** Those with an approved report. */ kelompok: { id: number; name: string }[]; added: Point[] }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState<number | null>(null);
  const [section, setSection] = useState<AdditionSection | null>(null);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<Point | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const [asked, setAsked] = useState(false);
  const [error, setError] = useState<Text | null>(null);
  const [saved, setSaved] = useState<Text | null>(null);
  const [pending, start] = useTransition();
  const field = useRef<HTMLDivElement>(null);
  const focusText = () => field.current?.querySelector("textarea")?.focus();

  const clear = () => {
    setText("");
    setEditing(null);
    setAsked(false);
  };
  const run = (work: () => Promise<{ error: Text | null }>, done: () => void) =>
    start(async () => {
      setSaved(null);
      const { error } = await work().catch(() => ({ error: both("Sambungan terputus. Cek internet, lalu coba lagi.", "The connection dropped. Check your internet, then try again.") }));
      setError(error);
      if (error) return;
      done();
      heading("stay");
      router.refresh();
    });
  const save = (again: boolean) => {
    setAsked(true);
    if (!section || !text.trim()) return;
    const values = { section, text };
    const stay = (message: Text) => {
      clear();
      setSaved(message);
      focusText();
    };
    if (editing) return run(() => changePointAction(editing.id, values), () => stay(both("Perubahan tersimpan", "Change saved")));
    const chosen = kelompok.find((k) => k.id === from);
    if (!chosen) return;
    run(
      () => addPointAction(month, chosen.id, values),
      () => {
        if (again) return stay(both(`Tersimpan untuk ${chosen.name}`, `Saved for ${chosen.name}`));
        clear();
        setOpen(false);
      },
    );
  };
  const edit = (point: Point) => {
    setEditing(point);
    setSection(point.section);
    setText(point.text);
    setAsked(false);
    setError(null);
    setSaved(null);
    focusText();
  };

  return (
    <Sheet
      beside
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setSaved(null);
        setRemoving(null);
      }}
      title={t("Tambah dari musyawarah", "Add from the musyawarah")}
      description={t("Hanya masuk ke halaman desa bulan ini. Laporan kelompok yang sudah disetujui tidak berubah.", "Only goes into this month’s desa pages. The approved report of the kelompok does not change.")}
      trigger={
        <Button tone={tone} icon="plus">
          {t("Tambah dari musyawarah", "Add from the musyawarah")}
        </Button>
      }
    >
      <div className={styles.panel}>
        <form
          className={styles.form}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            save(false);
          }}
        >
          <RequiredNote />
          {editing ? (
            <p>{t(`Mengubah tambahan untuk ${editing.kelompok}.`, `Changing a point for ${editing.kelompok}.`)}</p>
          ) : (
            <Chips
              label={t("Dari kelompok", "From which kelompok")}
              name="kelompok"
              value={from}
              choices={kelompok.map((k) => ({ value: k.id, label: k.name }))}
              onChange={setFrom}
              missing={asked && from === null ? t("Pilih dulu kelompoknya.", "Choose the kelompok first.") : null}
              hint={t("Hanya kelompok yang laporannya sudah disetujui.", "Only kelompok whose report is approved.")}
            />
          )}
          <Chips
            label={t("Jenis", "Kind")}
            name="section"
            value={section}
            choices={ADDITION_SECTIONS.map((s) => ({ value: s, label: t(ITEM_LABEL[s]) }))}
            onChange={setSection}
            missing={asked && !section ? t("Pilih dulu jenisnya.", "Choose the kind first.") : null}
          />
          <div ref={field}>
            <TextArea
              label={t("Isinya", "What it says")}
              required
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={MAX_BULLET_LENGTH}
              rows={3}
              error={asked && !text.trim() ? t("Tulis dulu isinya.", "Write the text first.") : null}
            />
          </div>
          {error && (
            <Warning title={t("Belum berhasil", "That did not work")} tone="danger">
              {t(error)}
            </Warning>
          )}
          {saved && <Notice title={t(saved)} />}
          <div className={styles.buttons}>
            <Button type="submit" disabled={pending} aria-busy={pending}>
              {pending ? t("Sebentar", "One moment") : editing ? t("Simpan perubahan", "Save the change") : t("Simpan tambahan", "Save")}
            </Button>
            {editing ? (
              <Button tone="outline" disabled={pending} onClick={clear}>
                {t("Batal", "Cancel")}
              </Button>
            ) : (
              <Button tone="outline" disabled={pending} onClick={() => save(true)}>
                {t("Simpan, tulis lagi", "Save, write another")}
              </Button>
            )}
          </div>
        </form>
        {added.length > 0 && (
          <section className={styles.before}>
            <h3>{t(`Sudah ditambahkan (${added.length})`, `Added so far (${added.length})`)}</h3>
            <ul>
              {added.map((a) => (
                <li key={a.id}>
                  <p>{a.text}</p>
                  <p className={styles.hint}>
                    {a.kelompok}, {t(ITEM_LABEL[a.section]).toLowerCase()}. {t(`Oleh ${a.addedBy}, ${formatDateTime(a.addedAt, SYDNEY, t)} waktu Sydney.`, `By ${a.addedBy}, ${formatDateTime(a.addedAt, SYDNEY, t)} Sydney time.`)}
                    {a.changedAt && ` ${t(`Diubah ${formatDateTime(a.changedAt, SYDNEY, t)}.`, `Changed ${formatDateTime(a.changedAt, SYDNEY, t)}.`)}`}
                  </p>
                  {a.canChange && editing?.id !== a.id && (
                    <div className={styles.own}>
                      {removing === a.id ? (
                        <>
                          <button type="button" className={styles.danger} disabled={pending} onClick={() => run(() => removePointAction(a.id), () => setRemoving(null))}>
                            {t("Ya, hapus", "Yes, delete")}
                          </button>
                          <button type="button" disabled={pending} onClick={() => setRemoving(null)}>
                            {t("Batal", "Cancel")}
                          </button>
                        </>
                      ) : (
                        <>
                          <button type="button" disabled={pending} onClick={() => edit(a)} aria-label={t(`Ubah: ${a.text}`, `Change: ${a.text}`)}>
                            <Icon name="pencil-line" size={18} />
                            {t("Ubah", "Change")}
                          </button>
                          <button type="button" disabled={pending} onClick={() => setRemoving(a.id)} aria-label={t(`Hapus: ${a.text}`, `Delete: ${a.text}`)}>
                            <Icon name="trash" size={18} />
                            {t("Hapus", "Delete")}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Sheet>
  );
}
