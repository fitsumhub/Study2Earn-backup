import { createContext, useContext, useLayoutEffect, useState, type RefObject } from "react";

/** Design size of a slide. On the stage it is scaled to fit, so every slide is drawn for 1280×720. */
export const CANVAS_W = 1280;
export const CANVAS_H = 720;

/** Portrait windows narrower than this read as a scrolling page instead of a 16:9 stage. */
const FLOW_MAX_WIDTH = 1100;
const PHONE_LANDSCAPE_MAX_HEIGHT = 480;

export type DeckToolbarKind = "full" | "compact" | "rail";

export type DeckLayout = {
  /**
   * stage: the slide canvas, scaled to the largest size that fits.
   * flow: portrait phones and tablets, where the slide reflows at real size and scrolls.
   */
  mode: "stage" | "flow";
  canvasW: number;
  canvasH: number;
  scale: number;
  /** full: every tool. compact: back, count, next and More. rail: compact, along the side. */
  toolbar: DeckToolbarKind;
};

export const PRINT_LAYOUT: DeckLayout = {
  mode: "stage",
  canvasW: CANVAS_W,
  canvasH: CANVAS_H,
  scale: 1,
  toolbar: "full",
};

type Measured = { vw: number; vh: number; stageW: number; stageH: number; coarse: boolean };

/** Uses only the window, never the stage, so the toolbar cannot change because of its own size. */
function pickToolbar({ vw, vh, coarse }: Measured): DeckToolbarKind {
  if (vw > vh && vh < PHONE_LANDSCAPE_MAX_HEIGHT) return "rail";
  if (vw < 1024 || (coarse && vw < 1400)) return "compact";
  return "full";
}

export function computeDeckLayout(m: Measured): DeckLayout {
  const toolbar = pickToolbar(m);

  if (m.vw < FLOW_MAX_WIDTH && m.vh > m.vw) {
    return { mode: "flow", canvasW: m.stageW, canvasH: m.stageH, scale: 1, toolbar };
  }

  const padX = toolbar === "rail" ? 6 : 12;
  const padY = toolbar === "rail" ? 4 : 6;
  const availW = Math.max(160, m.stageW - padX * 2);
  const availH = Math.max(90, m.stageH - padY * 2);

  let canvasW = CANVAS_W;
  let canvasH = CANVAS_H;
  // Landscape touch tablets are closer to 4:3. A canvas of the same area but their own shape
  // fills the screen and shows larger text than a letterboxed 16:9 slide.
  const aspect = availW / availH;
  if (m.coarse && toolbar === "compact" && m.vw >= 900 && aspect < 1.66) {
    canvasW = Math.round(
      Math.min(CANVAS_W, Math.max(1120, Math.sqrt(CANVAS_W * CANVAS_H * aspect))),
    );
    canvasH = Math.round(Math.max(CANVAS_H, canvasW / aspect));
  }

  return {
    mode: "stage",
    canvasW,
    canvasH,
    scale: Math.min(availW / canvasW, availH / canvasH),
    toolbar,
  };
}

function sameLayout(a: DeckLayout, b: DeckLayout) {
  return (
    a.mode === b.mode &&
    a.canvasW === b.canvasW &&
    a.canvasH === b.canvasH &&
    a.toolbar === b.toolbar &&
    Math.abs(a.scale - b.scale) < 0.0005
  );
}

/** Measures the stage and keeps the layout current. `measured` is false until the first measurement. */
export function useMeasuredDeckLayout(stageRef: RefObject<HTMLElement | null>): {
  layout: DeckLayout;
  measured: boolean;
} {
  const [state, setState] = useState({ layout: PRINT_LAYOUT, measured: false });

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = window.matchMedia("(pointer: coarse)");
    const update = () => {
      const layout = computeDeckLayout({
        vw: window.innerWidth,
        vh: window.innerHeight,
        stageW: stage.clientWidth,
        stageH: stage.clientHeight,
        coarse: pointer.matches,
      });
      setState((prev) =>
        prev.measured && sameLayout(prev.layout, layout) ? prev : { layout, measured: true },
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    window.addEventListener("resize", update);
    pointer.addEventListener("change", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      pointer.removeEventListener("change", update);
    };
  }, [stageRef]);

  return state;
}

const DeckLayoutContext = createContext<DeckLayout>(PRINT_LAYOUT);

export const DeckLayoutProvider = DeckLayoutContext.Provider;

/** The current layout, for slide content that behaves differently on the stage and in flow mode. */
export function useDeckLayout(): DeckLayout {
  return useContext(DeckLayoutContext);
}
