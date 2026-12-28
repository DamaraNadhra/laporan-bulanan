"use client";

import { useState, type CSSProperties, type ReactNode } from "react";

/** Things that stand in a row, one at a time: years, or kinds of period. A later one comes in from the right, an earlier one from the left. */
export function Slide({ at, children }: { at: number; children: ReactNode }) {
  const [shown, setShown] = useState(at);
  const [way, setWay] = useState(0);
  if (at !== shown) {
    setShown(at);
    setWay(Math.sign(at - shown));
  }
  // The first one is there with whatever holds it.
  const style = { "--from-x": `${way * 24}px`, "--from-y": "0px", "--delay": "0ms", "--enter-time": "240ms", "--on": Math.abs(way) } as CSSProperties;
  return (
    <div key={at} data-enter="" style={style}>
      {children}
    </div>
  );
}
