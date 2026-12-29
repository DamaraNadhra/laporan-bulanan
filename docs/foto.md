# Photos

Photos belong to a report, and to one of its six items when someone chooses one: at most 10, 10 MB each, JPEG, PNG, WebP, AVIF or HEIC. The server makes a new JPEG of at most 2000 px and throws the original away, which also removes location and camera data. A photo is visible to whoever may see the report's figures, through `/photos/<id>`, which asks every time.

## The check

Two open models look at every photo on our own server. No photo leaves it and there is no cost per photo.

| | First model | Second model |
| --- | --- | --- |
| Name | [image-safety-classifier-l](https://huggingface.co/OwenElliott/image-safety-classifier-l) | [SigLIP 2 base](https://huggingface.co/onnx-community/siglip2-base-patch16-224-ONNX), image part, int8 |
| Licence | MIT (built on SwiftFormer, Apache 2.0) | Apache 2.0 |
| Size | 111 MB | 95 MB |
| Looks at | The whole photo and five overlapping parts | The whole photo, compared with the descriptions in `workers/photo-words.json` |
| Can | Refuse from 0.9, hold from 0.5 | Hold from 0.7 |

- **Refused:** the photo is deleted and the person is told why. Only a note stays for admin.
- **Held:** only admin and the uploader see it until admin decides at `/admin/photos`.
- **The check cannot run:** the photo is held.

## How well it works

Measured on 26 December 2026 with openly licensed pictures from Wikimedia Commons, labelled by eye. The limits were chosen on set 1 and then tried unchanged on set 2.

| | Refused | Held | Let through |
| --- | --- | --- | --- |
| Set 1, 11 photos with open wounds or operations | 8 | 3 | 0 |
| Set 2, 13 such photos, 10 of them of one wound | 12 | 1 | 0 |
| Set 1, 150 ordinary photos (people, meetings, sport, beach, food, mosques, building work) | 3 | 7 | 140 |
| Set 2, 59 ordinary photos | 0 | 3 | 56 |

What that means:

- **It is a filter, not a guarantee.** 24 photos are too few to promise anything. Admin can remove a photo that slipped through, at `/admin/photos`.
- **Nudity was not measured here.** No explicit pictures were collected for this. The maker of the first model publishes his own results on its page.
- **It is strict about skin.** Six medical photos of a scar on a bare belly, and one beach photo, were refused as nudity. Expect the same for some swimming photos.
- **Raw meat can look like gore.** The one butcher's photo was refused. Of 12 qurban photos, 1 was held.
- **Old drawings and paintings of operations** pass.

`pnpm photos:measure <folder>` repeats this for a folder with one subfolder per kind. Measure again after changing a model or a limit in `src/lib/photos/check.ts`.

## Time and memory

- About 2 seconds per photo on an M-series Mac, one photo at a time. A small server is slower.
- In the Docker image the app used 560 MB right after checking a photo and 70 MB after a fresh start. The measuring program, which goes through hundreds of photos, peaked at 1 GB. The models are dropped a minute after the last photo.
- WhatsApp's container uses about 430 MB without a linked number, and making PDFs needs memory too. Everything together fits on a server with 2 GB, as long as it has swap: see [deploy.md](deploy.md#why-2-gb-is-enough).
- `pnpm photos:model` downloads the models once and checks their SHA-256. The Docker image contains them.

HEIC is read with [libheif-js](https://github.com/catdad-experiments/libheif-js) (LGPL-3.0), used unchanged as a separate package.
