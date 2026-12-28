import fs from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addPhoto, describePhoto, listPhotos, listPhotosForReview, openPhoto, recoverPhotos, removePhoto, reviewPhoto } from "@/lib/data/photos";
import { changeReport, saveReport, type ReportRef } from "@/lib/data/reports";
import { reportPhotos } from "@/lib/db/schema";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import type { Viewer } from "@/lib/permissions";
import { checkWithModel, decide, LIMITS, type PhotoCheck } from "@/lib/photos/check";
import { cleanPhoto, photoFormat } from "@/lib/photos/image";
import { MAX_PHOTO_BYTES, MAX_PHOTOS } from "@/lib/photos/limits";
import { modelFolder } from "@/lib/photos/worker";
import { COMPLETE, reportRow, SIGNATURE, testWorld } from "./helpers";

const month = { year: 2027, month: 3 };
const now = new Date("2027-04-02T00:00:00Z");
const heic = fs.readFileSync(path.join(import.meta.dirname, "fixtures/contoh.heic"));

const none = { gore: 0.01, explicit: 0.01 };
const fine: PhotoCheck = async () => ({ ...none, second: none });
const unsure: PhotoCheck = async () => ({ ...none, gore: (LIMITS.hold + LIMITS.reject) / 2, second: none });
const gory: PhotoCheck = async () => ({ ...none, gore: 0.99, second: none });
const explicit: PhotoCheck = async () => ({ ...none, explicit: 0.99, second: none });
const broken: PhotoCheck = async () => {
  throw new Error("no model");
};

let w: Awaited<ReturnType<typeof testWorld>>;
let ref: ReportRef;
let folder: string;
let picture: Uint8Array;

beforeEach(async () => {
  folder = await mkdtemp(path.join(os.tmpdir(), "foto-"));
  vi.stubEnv("STORAGE_DIR", folder);
  vi.spyOn(console, "error").mockImplementation(() => {});
  w = await testWorld();
  ref = { kelompokId: w.satu.id, month };
  picture = await sharp({ create: { width: 60, height: 40, channels: 3, background: "#5e9f88" } }).jpeg().toBuffer();
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(folder, { recursive: true, force: true });
});

const add = async (check: PhotoCheck = fine, viewer: Viewer = w.penerobos) => {
  const { photo } = await addPhoto(w.db, viewer, ref, { bytes: picture, name: "rak.jpg" }, { now, check });
  if (!photo) throw new Error("rejected");
  return photo;
};
const files = async () => (await readdir(path.join(folder, "foto")).catch(() => [])).length;
const canOpen = (viewer: Viewer, id: number) =>
  openPhoto(w.db, viewer, id, "small").then(
    async (file) => {
      await file.stream.cancel();
      return true;
    },
    (error) => {
      expect(error).toBeInstanceOf(NotFoundError);
      return false;
    },
  );
const approveReport = async () => {
  await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
  const sent = await changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now });
  await changeReport(w.db, w.ki, ref, { type: "approve", revision: sent.revision, signature: SIGNATURE }, { now });
};

describe("cleaning a photo", () => {
  it("removes location and camera, turns it the right way up and makes it smaller", async () => {
    const original = await sharp({ create: { width: 3000, height: 1000, channels: 3, background: "#194a3a" } })
      .withExif({ IFD0: { Make: "ContohHP" }, IFD3: { GPSLatitudeRef: "S", GPSLatitude: "33/1 52/1 0/1" } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    expect((await sharp(original).metadata()).exif).toBeDefined();
    const { full, small, width, height } = await cleanPhoto(original);
    expect([width, height]).toEqual([667, 2000]);
    for (const made of [full, small]) {
      const meta = await sharp(made).metadata();
      expect([meta.format, meta.exif, meta.xmp, meta.orientation]).toEqual(["jpeg", undefined, undefined, undefined]);
    }
  });

  it("reads an iPhone HEIC, PNG and WebP", async () => {
    expect(photoFormat(heic)).toBe("heic");
    const { full, width, height } = await cleanPhoto(heic);
    expect([width, height]).toEqual([320, 200]);
    const { data } = await sharp(full).extract({ left: 20, top: 20, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
    expect(data[0]).toBeGreaterThan(150);
    expect(data[1]).toBeLessThan(80);
    for (const format of ["png", "webp", "avif"] as const) {
      const bytes = await sharp(picture).toFormat(format).toBuffer();
      expect(photoFormat(bytes)).toBe(format);
      expect((await cleanPhoto(bytes)).width).toBe(60);
    }
  });

  it("refuses what is not a photo, whatever it is called", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>');
    const half = (await sharp({ create: { width: 900, height: 900, channels: 3, background: "red", noise: { type: "gaussian", mean: 128, sigma: 40 } } }).jpeg().toBuffer()).subarray(0, 5000);
    for (const bytes of [svg, Buffer.from("%PDF-1.7"), Buffer.alloc(0), half, heic.subarray(0, 300)]) {
      await expect(addPhoto(w.db, w.penerobos, ref, { bytes, name: "foto.jpg" }, { now, check: fine })).rejects.toMatchObject({ code: "unreadable" });
    }
    expect(await files()).toBe(0);
  });

  it("refuses a small file that unpacks into a huge picture", async () => {
    const bomb = await sharp({ create: { width: 9000, height: 9000, channels: 3, background: "#fff" } }).png().toBuffer();
    expect(bomb.byteLength).toBeLessThan(MAX_PHOTO_BYTES);
    await expect(cleanPhoto(bomb)).rejects.toThrow();
  });
});

describe("the check", () => {
  it("accepts, holds when unsure or broken, and rejects", async () => {
    expect((await add(fine)).state).toBe("approved");
    expect((await add(unsure)).state).toBe("held");
    expect((await add(broken)).state).toBe("held");
    expect(await files()).toBe(6);
    for (const [check, rejected] of [[gory, "gore"], [explicit, "explicit"]] as const) {
      expect(await addPhoto(w.db, w.penerobos, ref, { bytes: picture, name: "x.jpg" }, { now, check })).toEqual({ photo: null, rejected });
    }
    // Nothing of a rejected photo stays.
    expect(await files()).toBe(6);
    expect(await listPhotos(w.db, w.penerobos, ref, now)).toHaveLength(3);
    expect((await listPhotosForReview(w.db, w.admin, "held")).map((p) => p.reason)).toEqual(["gore", "unavailable"]);
    expect(await listPhotosForReview(w.db, w.admin, "rejected")).toHaveLength(2);
  });

  it("decides by the higher score, and only holds on the second model's word", () => {
    expect(decide({ ...none, second: none }).result).toBe("approved");
    expect(decide({ gore: LIMITS.hold, explicit: 0, second: none })).toMatchObject({ result: "held", reason: "gore" });
    expect(decide({ gore: LIMITS.hold, explicit: 1, second: none })).toMatchObject({ result: "rejected", reason: "explicit" });
    expect(decide({ ...none, second: { gore: 1, explicit: 0 } })).toMatchObject({ result: "held", reason: "gore" });
    expect(decide({ ...none, second: { gore: 0, explicit: LIMITS.secondHold } })).toMatchObject({ result: "held", reason: "explicit" });
  });

  it("gives a photo to admin when a restart cut its check off", async () => {
    const photo = await add();
    await w.db.update(reportPhotos).set({ moderation: "pending" }).where(eq(reportPhotos.id, photo.id));
    await recoverPhotos(w.db, new Date(now.getTime() + 60_000));
    expect(await listPhotosForReview(w.db, w.admin, "held")).toHaveLength(0);
    await recoverPhotos(w.db, new Date(now.getTime() + 6 * 60_000));
    expect(await listPhotosForReview(w.db, w.admin, "held")).toHaveLength(1);
  });

  it.skipIf(!fs.existsSync(path.join(modelFolder(), "siglip2-base-vision-int8.onnx")))("runs the real models on a plain picture", async () => {
    const scores = await checkWithModel((await cleanPhoto(heic)).full);
    expect(scores.gore).toBeGreaterThanOrEqual(0);
    expect(scores.second.gore + scores.second.explicit).toBeLessThan(0.5);
    expect(decide(scores).result).toBe("approved");
  }, 60_000);
});

describe("who may see a photo", () => {
  it("is the same as who may see the figures", async () => {
    const { id } = await add();
    for (const viewer of [w.penerobos, w.ki, w.ku, w.admin]) expect(await canOpen(viewer, id)).toBe(true);
    for (const viewer of [w.penerobosDua, w.kiDua, w.desa]) expect(await canOpen(viewer, id)).toBe(false);
    expect(await listPhotos(w.db, w.desa, ref, now)).toEqual([]);
    await expect(listPhotos(w.db, w.kiDua, ref, now)).rejects.toThrow(NotFoundError);

    await approveReport();
    expect(await canOpen(w.desa, id)).toBe(true);
    expect(await canOpen(w.kiDua, id)).toBe(false);
    await changeReport(w.db, w.admin, ref, { type: "reopen" }, { now });
    expect(await canOpen(w.desa, id)).toBe(false);
  });

  it("is only admin and the uploader while it is held", async () => {
    const { id } = await add(unsure);
    await approveReport();
    for (const viewer of [w.penerobos, w.admin]) expect(await canOpen(viewer, id)).toBe(true);
    for (const viewer of [w.ki, w.ku, w.desa, w.penerobosDua]) expect(await canOpen(viewer, id)).toBe(false);
    expect((await listPhotos(w.db, w.ki, ref, now)).map((p) => [p.state, p.visible])).toEqual([["held", false]]);
    expect(await listPhotos(w.db, w.desa, ref, now)).toEqual([]);
  });
});

describe("adding and removing", () => {
  it("is for those who fill in this report, while it can be edited", async () => {
    await expect(add(fine, w.ku)).resolves.toBeTruthy();
    for (const viewer of [w.ki, w.desa, w.admin]) await expect(add(fine, viewer)).rejects.toThrow(ForbiddenError);
    await expect(add(fine, w.penerobosDua)).rejects.toThrow(NotFoundError);
    const [photo] = await listPhotos(w.db, w.penerobos, ref, now);
    if (!photo) throw new Error("no photo");
    await expect(removePhoto(w.db, w.penerobosDua, ref, photo.id, now)).rejects.toThrow(NotFoundError);
    await expect(removePhoto(w.db, w.penerobosDua, { ...ref, kelompokId: w.dua.id }, photo.id, now)).rejects.toThrow(NotFoundError);
    await approveReport();
    await expect(add()).rejects.toMatchObject({ code: "not_editable" });
    await expect(removePhoto(w.db, w.penerobos, ref, photo.id, now)).rejects.toMatchObject({ code: "not_editable" });
    await expect(describePhoto(w.db, w.penerobos, ref, photo.id, { caption: "x", item: null }, now)).rejects.toMatchObject({ code: "not_editable" });
    expect(await files()).toBe(2);
  });

  it("raises the revision, so the KI cannot approve what they have not seen", async () => {
    await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    const photo = await add(unsure);
    const sent = await changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now });
    await reviewPhoto(w.db, w.admin, photo.id, true, now);
    await expect(changeReport(w.db, w.ki, ref, { type: "approve", revision: sent.revision, signature: SIGNATURE }, { now })).rejects.toMatchObject({ code: "changed" });
  });

  it("keeps the caption, deletes the files, and stops at the limits", async () => {
    const photo = await add();
    await describePhoto(w.db, w.penerobos, ref, photo.id, { caption: "  Rak   buku baru ", item: "pembangunan" }, now);
    expect((await listPhotos(w.db, w.ki, ref, now))[0]).toMatchObject({ caption: "Rak buku baru", item: "pembangunan" });
    await expect(describePhoto(w.db, w.penerobos, ref, photo.id, { caption: "x".repeat(121), item: null }, now)).rejects.toMatchObject({ code: "caption_long" });
    await removePhoto(w.db, w.penerobos, ref, photo.id, now);
    expect(await files()).toBe(0);

    const big = new Uint8Array(MAX_PHOTO_BYTES + 1);
    await expect(addPhoto(w.db, w.penerobos, ref, { bytes: big, name: "x" }, { now, check: fine })).rejects.toMatchObject({ code: "too_large" });
    for (let i = 1; i < MAX_PHOTOS; i++) await add();
    const both = await Promise.allSettled([add(), add()]);
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await files()).toBe(MAX_PHOTOS * 2);
  });
});

describe("a photo that passes after the KI approved", () => {
  const minutes = (n: number) => new Date(now.getTime() + n * 60_000);
  const inReport = async (viewer = w.desa, at = minutes(10)) => (await listPhotos(w.db, viewer, ref, at)).filter((p) => p.state === "approved").length;

  it("stays out of the approved report until the KI approves again", async () => {
    const photo = await add(unsure);
    await approveReport();
    await reviewPhoto(w.db, w.admin, photo.id, true, minutes(5));

    expect(await inReport()).toBe(0);
    expect(await listPhotos(w.db, w.desa, ref, minutes(10))).toEqual([]);
    expect(await canOpen(w.desa, photo.id)).toBe(false);
    expect((await listPhotos(w.db, w.penerobos, ref, minutes(10)))[0]).toMatchObject({ state: "late", visible: true });
    expect((await listPhotosForReview(w.db, w.admin, "approved"))[0]).toMatchObject({ waitsForKi: true });

    await changeReport(w.db, w.admin, ref, { type: "reopen" }, { now: minutes(20) });
    const sent = await changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now: minutes(21) });
    expect((await listPhotos(w.db, w.ki, ref, minutes(22)))[0]).toMatchObject({ state: "approved", visible: true });
    await changeReport(w.db, w.ki, ref, { type: "approve", revision: sent.revision, signature: SIGNATURE }, { now: minutes(23) });
    expect(await inReport(w.desa, minutes(24))).toBe(1);
    expect(await canOpen(w.desa, photo.id)).toBe(true);
  });

  it("tells admin before deciding, and leaves photos the KI did see alone", async () => {
    await add();
    await add(unsure);
    await approveReport();
    expect(await inReport()).toBe(1);
    expect((await listPhotosForReview(w.db, w.admin, "held"))[0]).toMatchObject({ waitsForKi: true });
    expect((await listPhotosForReview(w.db, w.admin, "approved"))[0]).toMatchObject({ waitsForKi: false });
  });

  it("makes the KI look again when the check finishes while the report is with them", async () => {
    await saveReport(w.db, w.penerobos, ref, COMPLETE, now);
    let sent: { revision: number } | undefined;
    await add(async (image) => {
      sent = await changeReport(w.db, w.penerobos, ref, { type: "submit" }, { now });
      return fine(image);
    });
    await expect(changeReport(w.db, w.ki, ref, { type: "approve", revision: sent?.revision ?? 0, signature: SIGNATURE }, { now })).rejects.toMatchObject({ code: "changed" });
  });
});

describe("admin", () => {
  it("alone decides about held photos, once, and can take back one that passed", async () => {
    const held = await add(unsure);
    const passed = await add();
    for (const viewer of [w.penerobos, w.ki, w.ku, w.desa]) {
      await expect(reviewPhoto(w.db, viewer, held.id, true)).rejects.toThrow(ForbiddenError);
      await expect(listPhotosForReview(w.db, viewer, "held")).rejects.toThrow(ForbiddenError);
    }
    await reviewPhoto(w.db, w.admin, held.id, true);
    expect(await canOpen(w.ki, held.id)).toBe(true);
    await expect(reviewPhoto(w.db, w.admin, held.id, true)).rejects.toMatchObject({ code: "decided" });
    await reviewPhoto(w.db, w.admin, passed.id, false);
    expect(await canOpen(w.admin, passed.id)).toBe(false);
    expect(await files()).toBe(2);
    expect((await reportRow(w.db, w.satu.id))?.revision).toBeGreaterThan(1);
  });
});
