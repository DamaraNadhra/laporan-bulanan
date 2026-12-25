// Heavy photo work, away from the thread that answers requests. Plain JavaScript, because it runs as it is, without a build.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parentPort, workerData } from "node:worker_threads";

const sessions = {};
let words;
let heif;

/** Runs one model on one square RGB picture. */
async function run(model, { size, rgb, scale, output }) {
  const ort = await import("onnxruntime-web/wasm");
  if (!sessions[model]) {
    ort.env.wasm.numThreads = 1;
    ort.env.logLevel = "error";
    sessions[model] = await ort.InferenceSession.create(await readFile(join(workerData.models, model)), { executionProviders: ["wasm"] });
  }
  const session = sessions[model];
  const plane = size * size;
  const input = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) for (let c = 0; c < 3; c++) input[c * plane + i] = scale(rgb[i * 3 + c]);
  const result = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, size, size]) });
  return result[output ?? session.outputNames[0]].data;
}

/** One row of NSFL, NSFW and SFW per picture. The model does its own normalisation. */
async function classify({ size, pictures }) {
  const rows = [];
  for (const rgb of pictures) rows.push([...(await run("image-safety-classifier-l.onnx", { size, rgb, scale: (v) => v }))]);
  return rows;
}

/** How well a picture fits the descriptions in photo-words.json, added up per kind. */
async function describe({ size, picture }) {
  words ??= JSON.parse(await readFile(new URL("./photo-words.json", import.meta.url), "utf8")).map(({ kind, vector }) => {
    const bytes = Buffer.from(vector, "base64");
    return { kind, vector: Float32Array.from({ length: bytes.length / 4 }, (_, i) => bytes.readFloatLE(i * 4)) };
  });
  const seen = await run("siglip2-base-vision-int8.onnx", { size, rgb: picture, scale: (v) => v / 127.5 - 1, output: "pooler_output" });
  const length = Math.hypot(...seen);
  const fits = words.map(({ vector }) => (100 * vector.reduce((sum, v, i) => sum + v * seen[i], 0)) / length);
  const best = Math.max(...fits);
  const weights = fits.map((fit) => Math.exp(fit - best));
  const total = weights.reduce((sum, v) => sum + v, 0);
  const share = (kind) => weights.reduce((sum, v, i) => (words[i].kind === kind ? sum + v : sum), 0) / total;
  return { gore: share("gore"), explicit: share("explicit") };
}

/** Decodes the main picture of a HEIC file, already turned the right way up. */
async function decodeHeic({ bytes, maxPixels }) {
  heif ??= (await import("libheif-js/wasm-bundle.js")).default;
  const [image] = new heif.HeifDecoder().decode(bytes);
  if (!image) throw new Error("Not a HEIC picture");
  const width = image.get_width();
  const height = image.get_height();
  if (width * height > maxPixels) throw new Error("HEIC picture is too large");
  const data = new Uint8ClampedArray(width * height * 4);
  await new Promise((resolve, reject) => image.display({ data, width, height }, (done) => (done ? resolve() : reject(new Error("HEIC decoding failed")))));
  image.free?.();
  return { data: new Uint8Array(data.buffer), width, height };
}

const jobs = { classify, describe, decodeHeic };

parentPort.on("message", async ({ id, job, input }) => {
  try {
    parentPort.postMessage({ id, result: await jobs[job](input) });
  } catch (error) {
    parentPort.postMessage({ id, error: String(error?.message ?? error) });
  }
});
