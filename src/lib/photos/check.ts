import sharp from "sharp";
import { runInWorker } from "./worker";

type Kind = "gore" | "explicit";

/** From 0 to 1. `gore` is blood and injuries, `explicit` is nudity. */
export interface Scores extends Record<Kind, number> {
  /** The same from a second, different model. */
  second: Record<Kind, number>;
}

export type Reason = Kind | "unavailable";
export type Verdict = { result: "approved" | "rejected" | "held"; reason: Reason | null; scores: Scores | null };

/** Looks at a cleaned JPEG. Throws when it cannot. */
export type PhotoCheck = (jpeg: Buffer) => Promise<Scores>;

/**
 * From `reject` a photo is refused, from `hold` or `secondHold` admin looks at it first. The second model finds more but
 * is also wrong more often, so it never refuses a photo. How these were chosen, and how well they work, is in docs/foto.md.
 */
export const LIMITS = { hold: 0.5, reject: 0.9, secondHold: 0.7 } as const;

export function decide(scores: Scores): Verdict {
  const highest = (of: Record<Kind, number>): Kind => (of.gore >= of.explicit ? "gore" : "explicit");
  const reason = highest(scores);
  if (scores[reason] >= LIMITS.reject) return { result: "rejected", reason, scores };
  if (scores[reason] >= LIMITS.hold) return { result: "held", reason, scores };
  const second = highest(scores.second);
  if (scores.second[second] >= LIMITS.secondHold) return { result: "held", reason: second, scores };
  return { result: "approved", reason: null, scores };
}

/** The input size of both models. */
const SIDE = 224;
/** Besides the whole photo, five overlapping parts, so something small in a large photo is seen too. */
const PART = 0.6;
const PLACES = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
  [0.5, 0.5],
] as const;

/** OwenElliott/image-safety-classifier-l and Google's SigLIP 2, run on this server. No photo leaves it. */
export const checkWithModel: PhotoCheck = async (jpeg) => {
  const { data, info } = await sharp(jpeg).toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const picture = (part?: { left: number; top: number; width: number; height: number }) => {
    const photo = sharp(data, { raw: { width, height, channels } });
    return (part ? photo.extract(part) : photo).resize(SIDE, SIDE, { fit: "fill", kernel: "linear" }).raw().toBuffer();
  };
  const size = { width: Math.max(1, Math.floor(width * PART)), height: Math.max(1, Math.floor(height * PART)) };
  const whole = await picture();
  const pictures = [whole];
  for (const [x, y] of PLACES) {
    pictures.push(await picture({ ...size, left: Math.floor(x * (width - size.width)), top: Math.floor(y * (height - size.height)) }));
  }
  // Each row is NSFL, NSFW, SFW.
  const rows = await runInWorker("classify", { size: SIDE, pictures: pictures.map((p) => new Uint8Array(p)) });
  const highest = (column: number) => Math.max(...rows.map((r) => r[column] ?? Number.NaN));
  const second = await runInWorker("describe", { size: SIDE, picture: new Uint8Array(whole) });
  const scores = { gore: highest(0), explicit: highest(1), second };
  if (![scores.gore, scores.explicit, second.gore, second.explicit].every(Number.isFinite)) throw new Error("The photo models gave no scores");
  return scores;
};

/** Never throws: a check that cannot run means admin has to look. */
export async function judge(jpeg: Buffer, check: PhotoCheck = checkWithModel): Promise<Verdict> {
  try {
    return decide(await check(jpeg));
  } catch (error) {
    console.error("The photo check could not run, so the photo waits for admin.", error);
    return { result: "held", reason: "unavailable", scores: null };
  }
}
