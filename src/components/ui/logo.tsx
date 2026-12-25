/* eslint-disable @next/next/no-img-element -- small SVG files, nothing to optimise */

/** The mark alone, white, for the green bar. Pulled left because its box has built-in side space. */
export function LogoMark({ size = 24 }: { size?: number }) {
  return <img src="/mark-white.svg" alt="" width={size} height={size} style={{ flex: "none", marginLeft: -size / 8 }} />;
}

/** The mark with the name, for places where the app introduces itself. */
export function Logo({ height = 32, tone = "white" }: { height?: number; tone?: "white" | "color" }) {
  return (
    <img
      src={tone === "white" ? "/logo-white.svg" : "/logo.svg"}
      alt="Laporan Bulanan"
      height={height}
      width={Math.round((height * 395) / 64)}
    />
  );
}
