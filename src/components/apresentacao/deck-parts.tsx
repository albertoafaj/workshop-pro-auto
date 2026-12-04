import type { ReactNode } from "react";
import {
  BatteryFull,
  Lock,
  MoreHorizontal,
  Wifi,
  type LucideIcon,
} from "lucide-react";
import { BrandMark } from "@/components/brand";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/*  Brand                                                                      */
/* -------------------------------------------------------------------------- */

export function DeckBrand({
  tone = "light",
  size = 22,
  subtitle = true,
  className,
}: {
  tone?: "light" | "dark";
  size?: number;
  subtitle?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("deck-brand", tone === "dark" ? "deck-brand-dark" : "deck-brand-light", className)}>
      <BrandMark size={size} />
      <div className="deck-brand-text">
        <span>Workshop Pro</span>
        {subtitle ? <small>Gestão automotiva</small> : null}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Slide shell                                                                */
/* -------------------------------------------------------------------------- */

export function SlideBase({
  tone = "light",
  chapter,
  number,
  children,
  className,
}: {
  tone?: "light" | "dark";
  chapter: string;
  number: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "deck-slide",
        tone === "dark" ? "deck-slide-dark" : "deck-slide-light",
        className,
      )}
    >
      <div className="deck-slide-content">
        <div className="deck-slide-header">
          <DeckBrand tone={tone} size={20} />
          <div className="deck-slide-meta">
            <span className="deck-slide-chapter">{chapter}</span>
            <span className="deck-slide-number">{String(number).padStart(2, "0")}</span>
          </div>
        </div>
        {children}
      </div>
    </section>
  );
}

export function SlideFrame({
  tone = "light",
  chapter,
  number,
  title,
  lead,
  visual,
  children,
  layout,
  className,
  bodyClassName,
  titleClassName,
  note,
}: {
  tone?: "light" | "dark";
  chapter: string;
  number: number;
  title: ReactNode;
  lead?: ReactNode;
  visual?: ReactNode;
  children?: ReactNode;
  layout?: "split" | "wide";
  className?: string;
  bodyClassName?: string;
  titleClassName?: string;
  note?: ReactNode;
}) {
  const resolvedLayout = layout ?? (visual ? "split" : "wide");

  return (
    <SlideBase tone={tone} chapter={chapter} number={number} className={className}>
      <div
        className={cn(
          "deck-slide-body",
          resolvedLayout === "split" ? "deck-split" : "deck-wide",
          bodyClassName,
        )}
      >
        <div className="deck-copy">
          <h2 className={cn("deck-title", titleClassName)}>{title}</h2>
          {lead ? <p className="deck-lead">{lead}</p> : null}
          {children}
        </div>
        {visual ? <div className="deck-visual">{visual}</div> : null}
      </div>
      {note ? <div className="deck-note-strip">{note}</div> : null}
    </SlideBase>
  );
}

/* -------------------------------------------------------------------------- */
/*  Product screenshot in a browser frame                                      */
/* -------------------------------------------------------------------------- */

export function BrowserFrame({
  src,
  alt,
  height = 450,
  url = "app.workshoppro.com.br/dashboard",
  className,
  viewportClassName,
}: {
  src: string;
  alt: string;
  height?: number;
  url?: string;
  className?: string;
  viewportClassName?: string;
}) {
  return (
    <div className={cn("browser-frame", className)}>
      <div className="browser-bar">
        <span className="browser-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="browser-url">
          <Lock aria-hidden="true" />
          <span>{url}</span>
        </span>
        <span className="browser-tools" aria-hidden="true">
          <Wifi />
          <BatteryFull />
          <MoreHorizontal />
        </span>
      </div>
      <div className={cn("browser-viewport", viewportClassName)} style={{ height }}>
        <img className="browser-image" src={src} alt={alt} draggable={false} />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Small UI pieces                                                            */
/* -------------------------------------------------------------------------- */

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "primary",
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: "primary" | "success" | "warning" | "info";
  className?: string;
}) {
  return (
    <div className={cn("stat-card", className)}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {hint ? <span className="stat-hint">{hint}</span> : null}
      {Icon ? (
        <span className={cn("stat-icon", `stat-icon-${tone}`)} aria-hidden="true">
          <Icon />
        </span>
      ) : null}
    </div>
  );
}

export function FeatureRow({
  icon: Icon,
  title,
  description,
  tone = "primary",
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  tone?: "primary" | "success" | "warning" | "info" | "violet";
}) {
  return (
    <div className="feature-row">
      <span className={cn("feature-icon", `feature-icon-${tone}`)} aria-hidden="true">
        <Icon />
      </span>
      <div>
        <p className="feature-title">{title}</p>
        <p className="feature-desc">{description}</p>
      </div>
    </div>
  );
}

export function DeckChip({
  children,
  icon: Icon,
  tone = "default",
}: {
  children: ReactNode;
  icon?: LucideIcon;
  tone?: "default" | "primary" | "success" | "warning";
}) {
  return (
    <span className={cn("deck-chip", `deck-chip-${tone}`)}>
      {Icon ? <Icon aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export function DeckKey({ children }: { children: ReactNode }) {
  return <kbd className="deck-key">{children}</kbd>;
}
