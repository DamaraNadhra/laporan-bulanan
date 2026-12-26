/** Time zones a kelompok can have, with the cities people know them by. */
export const TIMEZONES = [
  { id: "Australia/Sydney", label: "Sydney, Melbourne, Canberra" },
  { id: "Australia/Brisbane", label: "Brisbane, Cairns" },
  { id: "Australia/Adelaide", label: "Adelaide" },
  { id: "Australia/Darwin", label: "Darwin" },
  { id: "Australia/Perth", label: "Perth" },
  { id: "Australia/Hobart", label: "Hobart" },
  { id: "Pacific/Auckland", label: "Auckland, Wellington" },
  { id: "Pacific/Rarotonga", label: "Rarotonga" },
] as const;

/** Country code for a phone number typed without one. */
export function countryCode(timezone: string | null | undefined) {
  if (timezone === "Pacific/Rarotonga") return "682";
  return timezone === "Pacific/Auckland" ? "64" : "61";
}

export function timezoneLabel(id: string) {
  return TIMEZONES.find((t) => t.id === id)?.label ?? id;
}
