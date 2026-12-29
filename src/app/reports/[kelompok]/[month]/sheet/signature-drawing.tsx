"use client";

import { useLayoutEffect, useRef } from "react";
import { landSignature } from "@/components/report/signature-flight";
import { signatureView, strokePath, type Signature } from "@/lib/report/signature";
import styles from "./report-sheet.module.css";

/** The KI's own lines, drawn from numbers only. Right after he signed, they come down here from the box he drew them in. */
export function SignatureDrawing({ signature }: { signature: Signature }) {
  const place = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => (place.current ? landSignature(place.current) : undefined), []);
  return (
    <svg ref={place} className={styles.signature} viewBox={signatureView(signature)} preserveAspectRatio="xMinYMax meet" role="img" aria-label="Tanda tangan KI">
      {signature.map((stroke, i) => (
        <path key={i} d={strokePath(stroke)} />
      ))}
    </svg>
  );
}
