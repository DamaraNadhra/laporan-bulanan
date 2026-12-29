import type { Lang } from "@/lib/language";

/** Indonesia, or the United Kingdom. Decoration: the letters beside it say which language it is. */
export function Flag({ lang, className }: { lang: Lang; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 60 40" width={24} height={16} aria-hidden focusable={false}>
      {lang === "id" ? (
        <>
          <path fill="#fff" d="M0 0h60v40H0z" />
          <path fill="#ce1126" d="M0 0h60v20H0z" />
        </>
      ) : (
        <>
          <path fill="#012169" d="M0 0h60v40H0z" />
          <path stroke="#fff" strokeWidth={8} d="M0 0l60 40M60 0L0 40" />
          <path stroke="#c8102e" strokeWidth={2.7} d="M-.74 1.1l30 20M60.74 38.9l-30-20M.74 41.1l30-20M59.26-1.1l-30 20" />
          <path stroke="#fff" strokeWidth={13.4} d="M30 0v40M0 20h60" />
          <path stroke="#c8102e" strokeWidth={8} d="M30 0v40M0 20h60" />
        </>
      )}
    </svg>
  );
}
