"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { timeLeft } from "@/lib/time";

/** `Sisa 1 jam 12 menit`, counting down. Loads the page again when the time is up. */
export function TimeLeft({ until, now }: { until: Date; now: Date }) {
  const router = useRouter();
  const [time, setTime] = useState(now);
  useEffect(() => {
    const tick = () => {
      setTime(new Date());
      if (Date.now() >= until.getTime()) {
        clearInterval(timer);
        router.refresh();
      }
    };
    const timer = setInterval(tick, 15_000);
    return () => clearInterval(timer);
  }, [router, until]);
  return <>Sisa {timeLeft(until, time)}</>;
}
