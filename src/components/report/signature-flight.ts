import { BOX, signatureView, strokePath, type Signature } from "@/lib/report/signature";
import styles from "./signature-flight.module.css";

/**
 * The KI's signature goes from the box he drew it in to its place on the report. The panel and the report are two pages,
 * so a copy crosses over: `liftSignature` makes it as the panel goes, `landSignature` brings it down on the report.
 */
interface Flight {
  /** Someone closed the panel before the report was there, so nothing is left to lift. */
  closed?: boolean;
  copy?: SVGSVGElement;
}
let flight: Flight | null = null;

const FLIGHT_MS = 620;
/** As long as `Sheet` takes to leave a phone. */
const PANEL_MS = 300;
/** A copy that finds no report does not stay on the screen. */
const LOST_MS = 3000;

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Right before going to the report. */
export function expectSignature() {
  flight = {};
}

export function panelClosed() {
  if (flight) flight.closed = true;
}

/** When the box leaves the page. Does nothing unless its report is next. */
export function liftSignature(box: HTMLElement, signature: Signature) {
  if (!flight || flight.closed || flight.copy || calm()) return;
  const { left, top, width } = box.getBoundingClientRect();
  const unit = width / BOX.width;
  const view = signatureView(signature);
  const [x = 0, y = 0, w = 0, h = 0] = view.split(" ").map(Number);
  const copy = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  copy.setAttribute("viewBox", view);
  copy.setAttribute("class", styles.copy ?? "");
  copy.setAttribute("aria-hidden", "true");
  for (const stroke of signature) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", strokePath(stroke));
    copy.append(path);
  }
  Object.assign(copy.style, { left: `${left + x * unit}px`, top: `${top + y * unit}px`, width: `${w * unit}px`, height: `${h * unit}px` });
  leavePanel(box);
  document.body.append(copy);
  flight.copy = copy;
  setTimeout(() => copy.isConnected && !copy.getAnimations().length && copy.remove(), LOST_MS);
}

/** The panel would be gone at once with its page. A copy without the signature leaves the way the panel always does. */
function leavePanel(box: HTMLElement) {
  let panel: HTMLElement = box;
  while (panel.parentElement && panel.parentElement !== document.body) panel = panel.parentElement;
  const copy = panel.cloneNode(true) as HTMLElement;
  copy.inert = true;
  copy.className = styles.panel ?? "";
  copy.querySelectorAll("[role=application] path").forEach((path) => path.remove());
  copy.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
  document.body.append(copy);
  copy.getBoundingClientRect();
  copy.querySelectorAll("[data-open]").forEach((e) => {
    e.removeAttribute("data-open");
    e.setAttribute("data-ending-style", "");
  });
  setTimeout(() => copy.remove(), PANEL_MS);
}

/** On the report: shows the place of the signature, and lets the copy come down on it. Returns what undoes it. */
export function landSignature(place: SVGSVGElement) {
  const coming = flight;
  if (!coming) return;
  flight = null;
  const { copy } = coming;
  const stamp = place.parentElement?.querySelector<SVGElement>("[data-icon=stamp]");
  const show = (opacity: string) => [place, stamp].forEach((e) => e && (e.style.opacity = opacity));
  if (copy) show("0");
  let begun = false;
  // The page first settles on its text size.
  const frame = requestAnimationFrame(() => {
    begun = true;
    place.scrollIntoView({ block: "center" });
    if (!copy) return;
    const from = copy.getBoundingClientRect();
    const room = place.getBoundingClientRect();
    const { width, height } = place.viewBox.baseVal;
    const unit = Math.min(room.width / width, room.height / height);
    // From here on it belongs to the page, so it stays on its way when someone scrolls.
    Object.assign(copy.style, { position: "absolute", left: `${from.left + scrollX}px`, top: `${from.top + scrollY}px` });
    const to = `translate(${room.left - from.left}px, ${room.bottom - height * unit - from.top}px) scale(${(width * unit) / from.width})`;
    const { strokeWidth } = getComputedStyle(place.firstElementChild ?? place);
    const down = copy.animate([{ transform: "none" }, { transform: to, strokeWidth }], { duration: FLIGHT_MS, easing: "cubic-bezier(0.77, 0, 0.175, 1)", fill: "forwards" });
    down.onfinish = () => {
      show("");
      copy.remove();
      stamp?.animate([{ transform: "scale(1.7)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
    };
  });
  return () => {
    cancelAnimationFrame(frame);
    show("");
    if (begun) copy?.remove();
    else flight = coming;
  };
}
