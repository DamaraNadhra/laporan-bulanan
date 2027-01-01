/** `Siaaap`, `makasiiih` and `assalamu'alaikum` are written in many ways, so a letter never counts twice and marks not at all. */
const plain = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/['’‘`ʼ]/g, "")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}?]+/gu, " ")
    .replace(/(\p{L})\1+/gu, "$1")
    .trim();
const words = (list: string) => new Set(plain(list).split(" "));

const THANKS = words(
  "siap sip ok oke okey okay okeh baik baiklah iya yes yap yup noted paham mengerti mantap makasih makasi terimakasih trimakasih trima terima kasih trims tks thx thanks thank you tengkyu suwun nuwun matur syukron good great nice nggih inggih monggo sama amin jazakallah jazakumullah jazakallahu jazakumullahu jazaakumullahu khoiro khoir khoiron khairan khairon khair alhamdulillah barakallah barakallahu fiik fikum insyaallah insya masyaallah masya allah waalaikumsalam waalaikumussalam waalaikumsallam waalaikum wassalam wasalam",
);
const GREETING = words("assalamualaikum assalamu alaikum asalamualaikum ass asw aslm salam halo hallo hai hi hello hey hei selamat met pagi siang sore malam permisi punten tes test p");
/** Goes with either of the two. */
const AROUND = words("ya pak bapak bu ibu bang mas mbak kak min admin bot atas banyak info infonya informasinya bantuannya wr wb warahmatullah warahmatullahi warohmatullohi wabarakatuh wabarokatuh");
/** Done, as an answer to a reminder. Next to anything else it can be a question: "sudah oke". */
const DONE = words("sudah udah sdh udh done");

/**
 * What can be answered without the AI: `quiet` for plain thanks and confirmations, which want no answer, and `greeting`.
 * Null for everything else, also with one word that is not in the lists, so a question is never taken for thanks.
 */
export function smallTalk(text: string): "quiet" | "greeting" | null {
  const said = plain(text);
  // Only 🙏 or 👍.
  if (!said) return "quiet";
  const all = said.replace(/\?/g, " ").split(" ").filter(Boolean);
  const only = (...lists: Set<string>[]) => all.every((w) => lists.some((l) => l.has(w)));
  if (!all.length) return null;
  const asks = said.includes("?");
  if (only(GREETING, AROUND) && (all.some((w) => GREETING.has(w)) || !all.includes("ya"))) return "greeting";
  return !asks && (only(THANKS, AROUND, GREETING) || only(DONE, AROUND)) ? "quiet" : null;
}
