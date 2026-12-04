import { useId } from "react";
import { cn } from "@/lib/utils";

export function BrandMark({ className, size = 36 }: { className?: string; size?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`brand-${id}`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5D84FF" />
          <stop offset="1" stopColor="#1E45E8" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="17" fill={`url(#brand-${id})`} />
      <path
        d="M15 22.5L23 42.5L32 27L41 42.5L49 22.5"
        stroke="white"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M48.5 15.5L54 21" stroke="white" strokeWidth="3" strokeLinecap="round" opacity="0.55" />
    </svg>
  );
}

export function BrandLockup({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark size={34} />
      {!compact ? (
        <div className="leading-none">
          <p className="font-display text-[15px] font-bold tracking-tight text-white">Workshop Pro</p>
          <p className="mt-1 text-[9px] font-medium uppercase tracking-[0.2em] text-white/40">Gestão automotiva</p>
        </div>
      ) : null}
    </div>
  );
}
