'use client';

import {
  decodeWorkItOut,
  decodeWorkItOutDrawing,
  encodeWorkItOut,
  fitWorkItOut,
  WORK_IT_OUT_MAX_LENGTH,
  WORK_IT_OUT_PAGE_ASPECT,
  workItOutPageRect,
  type WorkItOutStroke,
} from '@/lib/classroom';
import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { LIME } from './ui';

const PAPER = '#FFF9EC';
const INK_COLORS = ['#22222C', '#1F5FBF', '#C0392B', '#2E7D32'];
const WIDTHS = [3, 5, 8];
const ERASER_RADIUS = 22;
const PAGE_FULL_MESSAGE = 'This page is full. Erase something to keep writing.';

/** A pad stroke in page-width units (x, y and width divided by the page width). */
interface LiveStroke {
  points: { x: number; y: number }[];
  color: string;
  width: number;
}

function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, size };
}

function PaperLines({ width, height }: { width: number; height: number }) {
  const lines: number[] = [];
  for (let y = 30; y < height; y += 30) lines.push(y);
  return (
    <>
      {lines.map((y) => <line key={y} x1={0} x2={width} y1={y} y2={y} stroke="#5C7CB8" strokeOpacity={0.22} strokeWidth={1} />)}
      <line x1={40} x2={40} y1={0} y2={height} stroke="#D9776A" strokeOpacity={0.35} strokeWidth={1} />
    </>
  );
}

function strokePath(points: { x: number; y: number }[]) {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
}

function renderStroke(points: { x: number; y: number }[], color: string, width: number, alpha: number, key: string | number) {
  if (points.length === 1) {
    return <circle key={key} cx={points[0]!.x} cy={points[0]!.y} r={Math.max(1, width / 2)} fill={color} fillOpacity={alpha} />;
  }
  return (
    <path
      key={key}
      d={strokePath(points)}
      fill="none"
      stroke={color}
      strokeOpacity={alpha}
      strokeWidth={Math.max(1, width)}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

/** Tallest a read-only drawing is shown before it is scaled down to fit. */
const VIEWER_MAX_HEIGHT = 420;
const LEGACY_VIEWER_HEIGHT = 200;

/** Read-only rendering of a student's drawn working (teacher grading view). */
export function WorkItOutDrawing({ strokes, aspect }: { strokes: WorkItOutStroke[]; aspect: number | null }) {
  const { ref, size } = useElementSize<HTMLDivElement>();
  // Known aspect: full width at the drawing's own proportions, capped in height.
  // Legacy drawings (no aspect recorded) keep the old fixed-height box.
  let drawWidth = size.width;
  let drawHeight = LEGACY_VIEWER_HEIGHT;
  if (aspect !== null) {
    drawHeight = size.width * aspect;
    if (drawHeight > VIEWER_MAX_HEIGHT) {
      drawHeight = VIEWER_MAX_HEIGHT;
      drawWidth = VIEWER_MAX_HEIGHT / aspect;
    }
  }
  return (
    <div ref={ref} className="w-full flex justify-center" style={{ height: size.width > 0 ? drawHeight : LEGACY_VIEWER_HEIGHT }}>
      {size.width > 0 && (
        <svg width={drawWidth} height={drawHeight} className="rounded-xl" style={{ background: PAPER }} aria-label="Student working">
          <PaperLines width={drawWidth} height={drawHeight} />
          {strokes.map((stroke, index) =>
            renderStroke(
              stroke.points.map((point) => ({ x: point.x * drawWidth, y: point.y * drawHeight })),
              stroke.color,
              stroke.width * drawWidth,
              stroke.alpha,
              index,
            ),
          )}
        </svg>
      )}
    </div>
  );
}

/** Shows working as a drawing when encoded, otherwise as plain text. */
export function WorkingView({ working }: { working: string }) {
  if (!working.trim()) return null;
  const drawing = decodeWorkItOutDrawing(working);
  return (
    <div className="mt-2">
      <p className="text-[11px] font-semibold text-[#2196F3] mb-1">Work it out</p>
      {drawing && drawing.strokes.length > 0
        ? <WorkItOutDrawing strokes={drawing.strokes} aspect={drawing.aspect} />
        : drawing ? null : <p className="text-sm text-foreground whitespace-pre-wrap">{working}</p>}
    </div>
  );
}

/** Saved working in page-width units. Drawings from other page shapes keep their proportions, anchored top-left. */
function loadStrokes(initialWorking: string): LiveStroke[] {
  const decoded = decodeWorkItOutDrawing(initialWorking);
  if (!decoded) return [];
  const area = fitWorkItOut(decoded.aspect, 1, WORK_IT_OUT_PAGE_ASPECT);
  return decoded.strokes.map((stroke) => ({
    points: stroke.points.map((point) => ({ x: point.x * area.width, y: point.y * area.height })),
    color: stroke.color,
    width: stroke.width * area.width,
  }));
}

function encodeStrokes(strokes: LiveStroke[], pageWidth: number, pageHeight: number) {
  return encodeWorkItOut(
    strokes.map((stroke) => ({
      points: stroke.points.map((point) => ({ x: point.x * pageWidth, y: point.y * pageWidth })),
      color: stroke.color,
      width: stroke.width * pageWidth,
    })),
    pageWidth,
    pageHeight,
  );
}

/** Full-screen drawing pad. Saving returns the encoded working string. */
export function WorkItOutPad({ initialWorking, onSave }: { initialWorking: string; onSave: (value: string) => void }) {
  const { ref, size } = useElementSize<HTMLDivElement>();
  const [strokes, setStrokes] = useState<LiveStroke[]>(() => loadStrokes(initialWorking));
  const [live, setLive] = useState<LiveStroke | null>(null);
  const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
  const [color, setColor] = useState(INK_COLORS[0]!);
  const [width, setWidth] = useState(4);
  const [pageFull, setPageFull] = useState(false);
  const drawingRef = useRef(false);
  const pageFullTimer = useRef<number | null>(null);
  const existing = decodeWorkItOut(initialWorking);
  const page = workItOutPageRect(size.width, size.height);

  useEffect(() => () => {
    if (pageFullTimer.current !== null) window.clearTimeout(pageFullTimer.current);
  }, []);

  const encoded = () => {
    if (strokes.length === 0 && initialWorking.trim() && !existing) return initialWorking;
    if (page.width <= 0) return initialWorking;
    return encodeStrokes(strokes, page.width, page.height);
  };

  const point = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / page.width, y: (event.clientY - rect.top) / page.width };
  };

  const eraseAt = (at: { x: number; y: number }) => {
    const radius = ERASER_RADIUS / page.width;
    setStrokes((current) =>
      current.filter((stroke) => !stroke.points.some((p) => Math.hypot(p.x - at.x, p.y - at.y) <= radius)),
    );
  };

  const showPageFull = () => {
    setPageFull(true);
    if (pageFullTimer.current !== null) window.clearTimeout(pageFullTimer.current);
    pageFullTimer.current = window.setTimeout(() => setPageFull(false), 3000);
  };

  const onDown = (event: PointerEvent<SVGSVGElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    const at = point(event);
    if (tool === 'pen') setLive({ points: [at], color, width: width / page.width });
    else eraseAt(at);
  };

  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!drawingRef.current) return;
    const at = point(event);
    // Ignore anything dragged off the page (same as iOS and Android).
    if (at.x < 0 || at.y < 0 || at.x > 1 || at.y > WORK_IT_OUT_PAGE_ASPECT) return;
    if (tool === 'pen') setLive((current) => (current ? { ...current, points: [...current.points, at] } : current));
    else eraseAt(at);
  };

  const onUp = () => {
    drawingRef.current = false;
    if (live && live.points.length > 0) {
      // The server keeps at most 200,000 characters of working; refuse strokes
      // that would push the saved drawing past the limit instead of corrupting it.
      const next = [...strokes, live];
      if (encodeStrokes(next, page.width, page.height).length > WORK_IT_OUT_MAX_LENGTH) showPageFull();
      else setStrokes(next);
    }
    setLive(null);
  };

  const toPage = (points: { x: number; y: number }[]) => points.map((p) => ({ x: p.x * page.width, y: p.y * page.width }));

  return (
    <div className="fixed inset-0 z-[70] bg-background flex flex-col p-4 sm:p-6 gap-3">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-lg font-semibold text-foreground">Work it out</h2>
        <button onClick={() => { setStrokes([]); setLive(null); }} className="px-3 py-2 text-sm text-foreground-muted hover:text-foreground">Clear</button>
        <button onClick={() => onSave(encoded())} className="px-3 py-2 text-sm font-semibold text-accent">Done</button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(['pen', 'eraser'] as const).map((option) => (
          <button
            key={option}
            onClick={() => setTool(option)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold ${tool === option ? 'text-black' : 'bg-white/[0.08] text-foreground'}`}
            style={tool === option ? { background: LIME } : undefined}
          >
            {option === 'pen' ? 'Pen' : 'Eraser'}
          </button>
        ))}
        <span className="flex-1" />
        {INK_COLORS.map((option) => (
          <button
            key={option}
            onClick={() => { setColor(option); setTool('pen'); }}
            aria-label={`Ink ${option}`}
            className="w-7 h-7 rounded-full"
            style={{ background: option, border: color === option ? '2px solid #fff' : '1px solid rgba(255,255,255,.2)' }}
          />
        ))}
        {WIDTHS.map((option) => (
          <button
            key={option}
            onClick={() => { setWidth(option); setTool('pen'); }}
            aria-label={`Line width ${option}`}
            className="rounded-full"
            style={{
              width: option + 10,
              height: option + 10,
              background: color,
              border: width === option ? '2px solid #fff' : '1px solid rgba(255,255,255,.2)',
            }}
          />
        ))}
      </div>

      <div ref={ref} className="relative flex-1 min-h-0">
        {page.width > 0 && (
          <div
            className="absolute rounded-2xl overflow-hidden"
            style={{ left: page.x, top: page.y, width: page.width, height: page.height, background: PAPER }}
          >
            <svg
              width={page.width}
              height={page.height}
              className="touch-none select-none cursor-crosshair"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            >
              <PaperLines width={page.width} height={page.height} />
              {strokes.map((stroke, index) => renderStroke(toPage(stroke.points), stroke.color, stroke.width * page.width, 1, index))}
              {live && renderStroke(toPage(live.points), live.color, live.width * page.width, 1, 'live')}
            </svg>
            {strokes.length === 0 && !live && (
              <p className="absolute left-[50px] top-4 text-base pointer-events-none" style={{ color: 'rgba(34,34,44,.35)' }}>
                Draw your working…
              </p>
            )}
          </div>
        )}
      </div>

      {pageFull
        ? <p role="status" className="text-[11px] font-semibold text-[#FF6B6B]">{PAGE_FULL_MESSAGE}</p>
        : <p className="text-[11px] text-foreground-muted">Your notes are kept until your teacher grades this task.</p>}
    </div>
  );
}
