/** `40 detik`, `12 menit`, `5 jam` */
export function inWords(seconds: number) {
  if (seconds < 90) return `${Math.max(1, Math.ceil(seconds))} detik`;
  if (seconds < 90 * 60) return `${Math.ceil(seconds / 60)} menit`;
  return `${Math.ceil(seconds / 3600)} jam`;
}
