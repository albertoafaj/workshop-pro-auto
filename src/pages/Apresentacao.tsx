import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import {
  DeckChrome,
  DeckHelp,
  DeckMobileHint,
  DeckNotes,
  DeckOverview,
} from "@/components/apresentacao/deck-chrome";
import { DECK_IMAGES, SLIDES } from "@/components/apresentacao/slides";
import "@/apresentacao.css";

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const LAST_INDEX = SLIDES.length - 1;

function clampIndex(value: number) {
  return Math.max(0, Math.min(LAST_INDEX, value));
}

function indexFromParam(value: string | null) {
  if (!value) return 0;
  const byId = SLIDES.findIndex((slide) => slide.id === value);
  if (byId >= 0) return byId;
  const numeric = Number.parseInt(value, 10);
  if (Number.isFinite(numeric)) return clampIndex(numeric - 1);
  return 0;
}

function preloadImage(src: string) {
  return new Promise<void>((resolve) => {
    const image = new Image();
    image.onload = () => resolve();
    image.onerror = () => resolve();
    image.src = src;
    if (image.complete) resolve();
  });
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function ApresentacaoPage() {
  const [params, setParams] = useSearchParams();
  const index = indexFromParam(params.get("slide"));
  const slide = SLIDES[index];

  const [overlay, setOverlay] = useState<"overview" | "help" | null>(null);
  const [notesOpen, setNotesOpen] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [stageScale, setStageScale] = useState(1);
  const [portraitHint, setPortraitHint] = useState(false);
  const [hintDismissed, setHintDismissed] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const touchRef = useRef<{ x: number; y: number } | null>(null);

  const goTo = useCallback(
    (next: number) => {
      const target = clampIndex(next);
      setParams({ slide: SLIDES[target].id }, { replace: true });
    },
    [setParams],
  );

  /* Document shell ---------------------------------------------------------- */

  useEffect(() => {
    document.body.classList.add("deck-presenting");
    return () => document.body.classList.remove("deck-presenting");
  }, []);

  useEffect(() => {
    const previous = document.title;
    document.title = `${slide.title} · Workshop Pro`;
    return () => {
      document.title = previous;
    };
  }, [slide.title]);

  useEffect(() => {
    const style = document.createElement("style");
    style.id = "deck-page-rule";
    style.textContent = "@page { size: 1280px 720px; margin: 0; }";
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  /* Scale ------------------------------------------------------------------ */

  const updateScale = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    setStageScale(Math.max(0.1, Math.min(width / 1280, height / 720)));
  }, []);

  useLayoutEffect(() => {
    updateScale();
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(updateScale);
    observer.observe(stage);
    window.addEventListener("resize", updateScale);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateScale);
    };
  }, [updateScale]);

  /* Fullscreen ------------------------------------------------------------- */

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      /* Fullscreen can be blocked by the browser or an embedding frame. */
    }
  }, []);

  /* Portrait hint ---------------------------------------------------------- */

  useEffect(() => {
    const query = window.matchMedia("(max-width: 820px) and (orientation: portrait)");
    const update = () => setPortraitHint(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  /* Asset warm-up ---------------------------------------------------------- */

  useEffect(() => {
    DECK_IMAGES.forEach((src) => {
      void preloadImage(src);
    });
  }, []);

  /* PDF -------------------------------------------------------------------- */

  const handlePrint = useCallback(async () => {
    if (printing) return;
    setPrinting(true);
    try {
      await Promise.all(DECK_IMAGES.map((src) => preloadImage(src)));
      if (document.fonts?.ready) await document.fonts.ready;
      await new Promise((resolve) => window.setTimeout(resolve, 200));
      window.print();
    } finally {
      setPrinting(false);
    }
  }, [printing]);

  /* Keyboard --------------------------------------------------------------- */

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (target?.closest("button, a") && (event.key === " " || event.key === "Enter")) return;

      const isNext =
        event.key === "ArrowRight" ||
        event.key === "ArrowDown" ||
        event.key === "PageDown" ||
        event.key === " ";
      const isPrev =
        event.key === "ArrowLeft" || event.key === "ArrowUp" || event.key === "PageUp";

      if (isNext || isPrev) {
        if (overlay === "help") return;
        event.preventDefault();
        goTo(index + (isNext ? 1 : -1));
        return;
      }

      switch (event.key) {
        case "Home":
          event.preventDefault();
          goTo(0);
          break;
        case "End":
          event.preventDefault();
          goTo(LAST_INDEX);
          break;
        case "o":
        case "O":
          event.preventDefault();
          setOverlay((current) => (current === "overview" ? null : "overview"));
          break;
        case "n":
        case "N":
          event.preventDefault();
          setNotesOpen((current) => !current);
          break;
        case "f":
        case "F":
          event.preventDefault();
          void toggleFullscreen();
          break;
        case "p":
        case "P":
          event.preventDefault();
          void handlePrint();
          break;
        case "?":
          event.preventDefault();
          setOverlay((current) => (current === "help" ? null : "help"));
          break;
        case "Escape":
          if (overlay) {
            event.preventDefault();
            setOverlay(null);
          } else if (notesOpen) {
            event.preventDefault();
            setNotesOpen(false);
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goTo, handlePrint, index, notesOpen, overlay, toggleFullscreen]);

  /* Stage interactions ----------------------------------------------------- */

  const handleStageClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = (event.target as HTMLElement).closest("[data-deck-action]") as HTMLElement | null;
    if (!target) return;
    const action = target.getAttribute("data-deck-action");
    if (action === "next") goTo(index + 1);
    if (action === "print") void handlePrint();
  };

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (overlay || notesOpen) return;
    const touch = event.touches[0];
    if (!touch) return;
    touchRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const start = touchRef.current;
    touchRef.current = null;
    if (!start || overlay || notesOpen) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    goTo(index + (dx < 0 ? 1 : -1));
  };

  /* Render ----------------------------------------------------------------- */

  const SlideComponent = slide.Component;

  return (
    <div className="deck-app">
      <div
        className="deck-stage"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="deck-stage-inner" ref={stageRef}>
          <div
            className="deck-stage-scaler"
            style={{ transform: `scale(${stageScale})` }}
          >
            <div className="deck-stage-frame" key={slide.id} onClick={handleStageClick}>
              <SlideComponent />
            </div>
          </div>
        </div>
      </div>

      <DeckChrome
        index={index}
        total={SLIDES.length}
        notesOpen={notesOpen}
        printing={printing}
        isFullscreen={isFullscreen}
        onPrev={() => goTo(index - 1)}
        onNext={() => goTo(index + 1)}
        onOverview={() => setOverlay((current) => (current === "overview" ? null : "overview"))}
        onNotes={() => setNotesOpen((current) => !current)}
        onHelp={() => setOverlay((current) => (current === "help" ? null : "help"))}
        onPrint={() => void handlePrint()}
        onFullscreen={() => void toggleFullscreen()}
      />

      {overlay === "overview" ? (
        <DeckOverview
          slides={SLIDES}
          current={index}
          onSelect={(next) => {
            goTo(next);
            setOverlay(null);
          }}
          onClose={() => setOverlay(null)}
        />
      ) : null}

      {overlay === "help" ? <DeckHelp onClose={() => setOverlay(null)} /> : null}

      {notesOpen ? (
        <DeckNotes
          slide={slide}
          index={index}
          total={SLIDES.length}
          onClose={() => setNotesOpen(false)}
          onPrev={() => goTo(index - 1)}
          onNext={() => goTo(index + 1)}
        />
      ) : null}

      <DeckMobileHint
        show={portraitHint && !hintDismissed}
        onDismiss={() => setHintDismissed(true)}
      />

      <p className="deck-sr-only" aria-live="polite">
        Slide {index + 1} de {SLIDES.length}: {slide.title}
      </p>

      {createPortal(
        <div className="deck-print-root" aria-hidden="true" inert>
          {SLIDES.map(({ id, Component }) => (
            <div className="deck-print-slide" key={id}>
              <Component />
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
