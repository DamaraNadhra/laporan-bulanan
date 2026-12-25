import {
  CalendarClock,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleUserRound,
  Clock,
  Download,
  CloudOff,
  Eye,
  EyeOff,
  FileText,
  Hammer,
  HandCoins,
  Inbox,
  KeyRound,
  Lightbulb,
  ListChecks,
  Lock,
  LogOut,
  MessageSquareText,
  PencilLine,
  Plus,
  Send,
  Stamp,
  TrafficCone,
  TriangleAlert,
  Undo2,
  UserCheck,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import type { ItemKey } from "@/lib/report/types";

/** Every icon in the app, by the name design A uses for it. Lucide only, one stroke weight. */
const ICONS = {
  account: CircleUserRound,
  "calendar-clock": CalendarClock,
  "chart-column": ChartColumn,
  check: Check,
  "chevron-down": ChevronDown,
  "chevron-left": ChevronLeft,
  "chevron-right": ChevronRight,
  "circle-check": CircleCheck,
  clock: Clock,
  download: Download,
  "cloud-off": CloudOff,
  eye: Eye,
  "eye-off": EyeOff,
  "file-text": FileText,
  hammer: Hammer,
  "hand-coins": HandCoins,
  inbox: Inbox,
  key: KeyRound,
  lightbulb: Lightbulb,
  "list-checks": ListChecks,
  lock: Lock,
  "log-out": LogOut,
  "message-square-text": MessageSquareText,
  "pencil-line": PencilLine,
  plus: Plus,
  send: Send,
  stamp: Stamp,
  "traffic-cone": TrafficCone,
  "triangle-alert": TriangleAlert,
  "undo-2": Undo2,
  "user-check": UserCheck,
  "users-round": UsersRound,
  x: X,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export const ITEM_ICON: Record<ItemKey, IconName> = {
  absensi: "user-check",
  infaq: "hand-coins",
  sensus: "users-round",
  pembangunan: "hammer",
  kendala: "traffic-cone",
  usulan: "lightbulb",
};

/** Decorative by default: put the meaning in text beside it. */
export function Icon({ name, size = 22, strokeWidth = 2.2 }: { name: IconName; size?: number | string; strokeWidth?: number }) {
  const Drawing = ICONS[name];
  return <Drawing aria-hidden size={size} strokeWidth={strokeWidth} style={{ flex: "none" }} />;
}
