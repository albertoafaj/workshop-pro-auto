import { useEffect, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Grid2X2,
  Keyboard,
  Loader2,
  Maximize2,
  Minimize2,
  NotebookPen,
  Printer,
  RotateCw,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/brand";
import { cn } from "@/lib/utils";
import { DeckKey } from "./deck-parts";
import type { SlideDef } from "./slides";

/* -------------------------------------------------------------------------- */
/*  Focus                                                                      */
/* -------------------------------------------------------------------------- */

function useDialogFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const node = ref.current;
    const first = node?.querySelector<HTMLElement>(
      "button:not([disabled]), [href], input, textarea, select, [tabindex]:not([tabindex='-1'])",
    );
    first?.focus();

    return () => {
      previous?.focus();
    };
  }, []);

  return ref;
}

/* -------------------------------------------------------------------------- */
/*  Chrome                                                                     */
/* -------------------------------------------------------------------------- */

export function DeckChrome({
  index,
  total,
  notesOpen,
  printing,
  isFullscreen,
  onPrev,
  onNext,
  onOverview,
  onNotes,
  onHelp,
  onPrint,
  onFullscreen,
}: {
  index: number;
  total: number;
  notesOpen: boolean;
  printing: boolean;
  isFullscreen: boolean;
  onPrev: () => void;
  onNext: () => void;
  onOverview: () => void;
  onNotes: () => void;
  onHelp: () => void;
  onPrint: () => void;
  onFullscreen: () => void;
}) {
  return (
    <>
      <div
        className="deck-progress"
        role="progressbar"
        aria-label={`Slide ${index + 1} de ${total}`}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={index + 1}
      >
        <span style={{ width: `${((index + 1) / total) * 100}%` }} />
      </div>

      <div className="deck-chrome">
        <a
        className="deck-brand-chip"
        href="#/"
        title="Voltar ao sistema"
        aria-label="Voltar ao sistema Workshop Pro"
      >
        <BrandMark size={18} />
        <span>Workshop Pro</span>
        <span className="deck-demo-badge">DEMO</span>
      </a>

      <div className="deck-nav" aria-label="Navegação da apresentação">
        <button
          type="button"
          onClick={onPrev}
          disabled={index === 0}
          aria-label="Slide anterior"
          title="Slide anterior (←)"
        >
          <ChevronLeft />
        </button>
        <span className="deck-nav-counter">
          <strong>{String(index + 1).padStart(2, "0")}</strong>
          <span>/ {String(total).padStart(2, "0")}</span>
        </span>
        <button
          type="button"
          onClick={onNext}
          disabled={index === total - 1}
          aria-label="Próximo slide"
          title="Próximo slide (→)"
        >
          <ChevronRight />
        </button>
      </div>

      <div className="deck-tools">
        <button type="button" onClick={onOverview} title="Visão geral (O)" aria-label="Visão geral">
          <Grid2X2 />
        </button>
        <button
          type="button"
          onClick={onNotes}
          aria-pressed={notesOpen}
          className={cn(notesOpen && "is-active")}
          title="Roteiro do apresentador (N)"
          aria-label="Roteiro do apresentador"
        >
          <NotebookPen />
        </button>
        <button
          type="button"
          onClick={onFullscreen}
          aria-pressed={isFullscreen}
          title={isFullscreen ? "Sair da tela cheia (F)" : "Tela cheia (F)"}
          aria-label={isFullscreen ? "Sair da tela cheia" : "Entrar em tela cheia"}
        >
          {isFullscreen ? <Minimize2 /> : <Maximize2 />}
        </button>
        <button
          type="button"
          onClick={onPrint}
          disabled={printing}
          title="Exportar PDF (P)"
          aria-label="Exportar apresentação em PDF"
        >
          {printing ? <Loader2 className="deck-spin" /> : <Printer />}
        </button>
        <button type="button" onClick={onHelp} title="Atalhos (?)" aria-label="Atalhos de teclado">
          <Keyboard />
        </button>
      </div>
      </div>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*  Overview                                                                   */
/* -------------------------------------------------------------------------- */

export function DeckOverview({
  slides,
  current,
  onSelect,
  onClose,
}: {
  slides: SlideDef[];
  current: number;
  onSelect: (index: number) => void;
  onClose: () => void;
}) {
  const ref = useDialogFocus<HTMLDivElement>();

  return (
    <div
      className="deck-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="deck-modal deck-overview"
        role="dialog"
        aria-modal="true"
        aria-labelledby="deck-overview-title"
        ref={ref}
      >
        <div className="deck-modal-head">
          <div>
            <p className="deck-modal-eyebrow">Mapa da apresentação</p>
            <h2 id="deck-overview-title">Visão geral</h2>
            <p>Escolha um slide para abrir ou feche e continue pelo teclado.</p>
          </div>
          <button type="button" className="deck-modal-close" onClick={onClose} aria-label="Fechar visão geral">
            <X />
          </button>
        </div>

        <div className="deck-overview-grid">
          {slides.map((slide, index) => {
            const active = index === current;
            return (
              <button
                type="button"
                key={slide.id}
                className={cn("deck-overview-card", active && "is-active")}
                onClick={() => onSelect(index)}
                aria-current={active ? "true" : undefined}
              >
                <span className="deck-overview-number">{String(index + 1).padStart(2, "0")}</span>
                <span className="deck-overview-chapter">{slide.chapter}</span>
                <span className="deck-overview-title">{slide.title}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Help                                                                       */
/* -------------------------------------------------------------------------- */

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["→", "Espaço"], label: "Próximo slide" },
  { keys: ["←"], label: "Slide anterior" },
  { keys: ["Home", "End"], label: "Primeiro ou último slide" },
  { keys: ["O"], label: "Visão geral dos slides" },
  { keys: ["N"], label: "Roteiro do apresentador" },
  { keys: ["F"], label: "Entrar ou sair da tela cheia" },
  { keys: ["P"], label: "Exportar a apresentação em PDF" },
  { keys: ["?"], label: "Abrir esta ajuda" },
  { keys: ["Esc"], label: "Fechar painéis abertos" },
];

export function DeckHelp({ onClose }: { onClose: () => void }) {
  const ref = useDialogFocus<HTMLDivElement>();

  return (
    <div
      className="deck-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="deck-modal deck-help"
        role="dialog"
        aria-modal="true"
        aria-labelledby="deck-help-title"
        ref={ref}
      >
        <div className="deck-modal-head">
          <div>
            <p className="deck-modal-eyebrow">Apresentação</p>
            <h2 id="deck-help-title">Atalhos de teclado</h2>
            <p>Navegue sem sair do palco. Funciona melhor no desktop.</p>
          </div>
          <button type="button" className="deck-modal-close" onClick={onClose} aria-label="Fechar atalhos">
            <X />
          </button>
        </div>

        <div className="deck-shortcut-grid">
          {SHORTCUTS.map((shortcut) => (
            <div className="deck-shortcut" key={shortcut.label}>
              <span className="deck-shortcut-keys">
                {shortcut.keys.map((key) => (
                  <DeckKey key={key}>{key}</DeckKey>
                ))}
              </span>
              <span>{shortcut.label}</span>
            </div>
          ))}
        </div>

        <p className="deck-help-note">
          No celular, gire a tela para o modo paisagem para uma experiência de apresentação.
        </p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Speaker notes                                                              */
/* -------------------------------------------------------------------------- */

export function DeckNotes({
  slide,
  index,
  total,
  onClose,
  onPrev,
  onNext,
}: {
  slide: SlideDef;
  index: number;
  total: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <div className="deck-notes" role="complementary" aria-label="Roteiro do apresentador">
      <div className="deck-notes-head">
        <div>
          <p className="deck-notes-eyebrow">Roteiro do apresentador</p>
          <p className="deck-notes-progress">
            Slide {String(index + 1).padStart(2, "0")} de {String(total).padStart(2, "0")}
          </p>
        </div>
        <button type="button" className="deck-modal-close" onClick={onClose} aria-label="Fechar roteiro">
          <X />
        </button>
      </div>

      <div className="deck-notes-body">
        <span className="deck-notes-chapter">{slide.chapter}</span>
        <h3>{slide.title}</h3>
        <p>{slide.notes}</p>
        <div className="deck-notes-tip">
          <span>Dica</span>
          Use as setas para avançar enquanto mantém o roteiro aberto.
        </div>
      </div>

      <div className="deck-notes-footer">
        <button type="button" className="deck-notes-nav" onClick={onPrev} disabled={index === 0}>
          <ChevronLeft />
          Anterior
        </button>
        <button
          type="button"
          className="deck-notes-nav"
          onClick={onNext}
          disabled={index === total - 1}
        >
          Próximo
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Mobile hint                                                                */
/* -------------------------------------------------------------------------- */

export function DeckMobileHint({ show, onDismiss }: { show: boolean; onDismiss: () => void }) {
  if (!show) return null;

  return (
    <div className="deck-mobile-hint" role="status">
      <RotateCw aria-hidden="true" />
      <span>Gire o celular para ver os slides em tela cheia.</span>
      <button type="button" onClick={onDismiss} aria-label="Fechar dica">
        <X />
      </button>
    </div>
  );
}
