"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { describePhotoAction, removePhotoAction, type ReportAddress } from "@/app/laporan/[kelompok]/[bulan]/foto/actions";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { Icon } from "@/components/ui/icons";
import { SelectField } from "@/components/ui/select-field";
import { Sheet } from "@/components/ui/sheet";
import type { PhotoView, UploadResult } from "@/lib/data/photos";
import { ITEM_LABEL } from "@/lib/labels";
import { MAX_CAPTION, MAX_PHOTO_BYTES, MAX_PHOTOS, PHOTO_ACCEPT } from "@/lib/photos/limits";
import { randomId } from "@/lib/random-id";
import { ALL_ITEMS, type ItemKey } from "@/lib/report/types";
import styles from "./photos.module.css";
import { PhotoTile } from "./photo-tile";

interface Upload {
  key: string;
  name: string;
  /** 0 to 1 while sending, null while the server checks the photo. */
  sent: number | null;
  error: string | null;
}

const REFUSED = {
  explicit: "Foto ini ditolak otomatis karena tampak memuat ketelanjangan. Fotonya tidak disimpan.",
  gore: "Foto ini ditolak otomatis karena tampak memuat darah atau luka. Fotonya tidak disimpan.",
};

/** Sends one file and follows its progress, which `fetch` cannot do. */
function send(url: string, file: File, onProgress: (part: number | null) => void): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.setRequestHeader("content-type", "application/octet-stream");
    request.setRequestHeader("x-nama", encodeURIComponent(file.name));
    request.upload.onprogress = (e) => onProgress(e.lengthComputable && e.loaded < e.total ? e.loaded / e.total : null);
    request.onerror = () => reject(new Error("Sambungan terputus. Pilih fotonya lagi."));
    request.onload = () => {
      try {
        const body = JSON.parse(request.responseText);
        if (request.status === 200) resolve(body);
        else reject(new Error(body.error));
      } catch {
        reject(new Error("Foto belum terkirim. Coba lagi."));
      }
    };
    request.send(file);
  });
}

/** Adding, describing and removing photos while a report is being filled in. */
export function PhotoField({ address, photos }: { address: ReportAddress; photos: PhotoView[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [open, setOpen] = useState<PhotoView | null>(null);
  const sending = uploads.filter((u) => u.error === null).length;
  const left = MAX_PHOTOS - photos.length - sending;

  const update = (key: string, change: Partial<Upload>) =>
    setUploads((all) => all.map((u) => (u.key === key ? { ...u, ...change } : u)));

  async function add(files: File[]) {
    const chosen = files.map((file, i) => ({
      file,
      key: randomId(),
      error:
        file.size > MAX_PHOTO_BYTES
          ? "Lebih dari 10 MB. Pilih foto yang lebih kecil."
          : i >= left
            ? `Paling banyak ${MAX_PHOTOS} foto per laporan.`
            : null,
    }));
    setUploads((all) => [
      ...all.filter((u) => u.error === null),
      ...chosen.map(({ file, key, error }) => ({ key, name: file.name, sent: 0, error })),
    ]);
    // One after another: phones on a slow line finish sooner, and the server checks one photo at a time.
    for (const { file, key, error } of chosen) {
      if (error) continue;
      try {
        const url = `/laporan/${address.kelompok}/${address.bulan}/foto`;
        const result = await send(url, file, (sent) => update(key, { sent }));
        if (result.rejected) update(key, { error: REFUSED[result.rejected] });
        else {
          setUploads((all) => all.filter((u) => u.key !== key));
          router.refresh();
        }
      } catch (failure) {
        update(key, { error: failure instanceof Error ? failure.message : "Foto belum terkirim. Coba lagi." });
      }
    }
  }

  return (
    <div className={styles.field}>
      {(photos.length > 0 || sending > 0) && (
        <ul className={styles.grid}>
          {photos.map((photo) => (
            <li key={photo.id}>
              <button type="button" className={styles.open} onClick={() => setOpen(photo)}>
                <PhotoTile photo={photo} />
              </button>
            </li>
          ))}
          {uploads
            .filter((u) => u.error === null)
            .map((u) => (
              <li key={u.key} className={styles.waiting}>
                <span className={styles.bar} role="progressbar" aria-label={`Mengirim ${u.name}`} aria-valuenow={Math.round((u.sent ?? 1) * 100)}>
                  <span style={{ transform: `scaleX(${u.sent ?? 1})` }} />
                </span>
                {u.sent === null ? "Sedang diperiksa" : u.sent === 0 ? "Menunggu" : "Mengirim"}
              </li>
            ))}
        </ul>
      )}

      {uploads
        .filter((u) => u.error !== null)
        .map((u) => (
          <div key={u.key} className={styles.refused} role="alert">
            <Icon name="triangle-alert" />
            <p>
              <strong>{u.name}</strong>
              <br />
              {u.error}
            </p>
            <button type="button" className={styles.dismiss} aria-label="Tutup" onClick={() => setUploads((all) => all.filter((x) => x.key !== u.key))}>
              <Icon name="x" />
            </button>
          </div>
        ))}

      <input
        ref={input}
        type="file"
        accept={PHOTO_ACCEPT}
        multiple
        hidden
        aria-label="Pilih foto"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) void add(files);
        }}
      />
      {left > 0 ? (
        <button type="button" className={styles.add} onClick={() => input.current?.click()}>
          <Icon name="camera" />
          Tambah foto
        </button>
      ) : (
        <p className={styles.hint}>Sudah {MAX_PHOTOS} foto, jumlah paling banyak.</p>
      )}
      <p className={styles.hint}>Boleh dikosongkan. Paling banyak {MAX_PHOTOS} foto, 10 MB per foto. Data lokasi dihapus otomatis.{photos.length > 0 && " Tekan foto untuk memberi keterangan."}</p>

      <Sheet title="Foto" open={open !== null} onOpenChange={(next) => !next && setOpen(null)}>
        {open && <PhotoEditor key={open.id} address={address} photo={open} onDone={() => setOpen(null)} />}
      </Sheet>
    </div>
  );
}

function PhotoEditor({ address, photo, onDone }: { address: ReportAddress; photo: PhotoView; onDone: () => void }) {
  const [caption, setCaption] = useState(photo.caption ?? "");
  const [item, setItem] = useState<ItemKey | "">(photo.item ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (action: () => Promise<string | null>) =>
    start(async () => {
      const problem = await action();
      setError(problem);
      if (!problem) onDone();
    });
  return (
    <form
      className={styles.editor}
      onSubmit={(e) => {
        e.preventDefault();
        run(() => describePhotoAction(address, photo.id, { caption, item: item || null }));
      }}
    >
      <PhotoTile photo={photo} large />
      <TextField
        label="Keterangan"
        optional
        value={caption}
        onChange={(e) => setCaption(e.target.value)}
        maxLength={MAX_CAPTION}
        placeholder="Misalnya: rak buku baru"
        error={error}
      />
      <SelectField
        label="Bagian laporan"
        value={item}
        onChange={(e) => setItem(e.target.value as ItemKey | "")}
        options={[{ value: "", label: "Umum" }, ...ALL_ITEMS.map((value) => ({ value, label: ITEM_LABEL[value] }))]}
      />
      <Button type="submit" disabled={pending}>
        {pending ? "Sebentar" : "Simpan"}
      </Button>
      <Button tone="quiet" disabled={pending} onClick={() => run(() => removePhotoAction(address, photo.id))}>
        Hapus foto ini
      </Button>
    </form>
  );
}
