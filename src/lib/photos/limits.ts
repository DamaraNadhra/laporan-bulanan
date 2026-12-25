/** Shared with the browser, so nothing here may import server code. */
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_PHOTOS = 10;
export const MAX_CAPTION = 120;
/** With HEIC in the list, an iPhone hands over the original file, which the server converts itself. */
export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif,.heic,.heif";
