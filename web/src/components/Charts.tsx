import { useEffect, useRef, useState } from 'react';

export interface Point {
  x: number; // time in ms (line) or index (bars)
  y: number;
  label: string; // shown in the readout, e.g. "12 Nov"
}

const H = 170;
const PAD = { top: 12, right: 12, bottom: 22, left: 40 };

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => e.contentRect.width > 100 && setW(Math.round(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Up to 4 round tick values covering [lo, hi]. */
function ticks(lo: number, hi: number) {
  if (hi === lo) hi = lo + 1;
  const raw = (hi - lo) / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const out: number[] = [];
  const end = Math.ceil(hi / step - 1e-9) * step;
  for (let v = Math.floor(lo / step) * step; v <= end + step * 0.001; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

const short = (v: number) => (Math.abs(v) >= 10000 ? `${Math.round(v / 1000)}k` : `${Math.round(v * 10) / 10}`);

function Readout({ p, unit }: { p: Point | undefined; unit: string }) {
  return (
    <div className="chart-readout">
      {p ? (
        <>
          <b>
            {short(p.y)} {unit}
          </b>
          <span className="muted small"> {p.label}</span>
        </>
      ) : (
        <span className="muted small">No data yet</span>
      )}
    </div>
  );
}

/** One series over time. Tap or drag to read any point; the latest is shown by default. */
export function LineChart({ points, unit, zero }: { points: Point[]; unit: string; zero?: boolean }) {
  const [ref, width] = useWidth();
  const [sel, setSel] = useState<number | null>(null);
  const pts = [...points].sort((a, b) => a.x - b.x);
  const shown = pts[sel ?? pts.length - 1];
  if (pts.length === 0)
    return (
      <div ref={ref} className="chart">
        <Readout p={undefined} unit={unit} />
      </div>
    );

  const ys = pts.map((p) => p.y);
  const t = ticks(zero ? 0 : Math.min(...ys), Math.max(...ys));
  const [y0, y1] = [t[0], t.at(-1)!];
  const [x0, x1] = [pts[0].x, pts.at(-1)!.x];
  const iw = width - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const X = (x: number) => PAD.left + (x1 === x0 ? iw / 2 : ((x - x0) / (x1 - x0)) * iw);
  const Y = (y: number) => PAD.top + ih - ((y - y0) / (y1 - y0 || 1)) * ih;
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');

  const pick = (clientX: number, el: SVGSVGElement) => {
    const px = clientX - el.getBoundingClientRect().left;
    let best = 0;
    pts.forEach((p, i) => Math.abs(X(p.x) - px) < Math.abs(X(pts[best].x) - px) && (best = i));
    setSel(best);
  };
  const si = sel ?? pts.length - 1;

  return (
    <div ref={ref} className="chart">
      <Readout p={shown} unit={unit} />
      <svg
        width={width}
        height={H}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
        onPointerMove={(e) => e.buttons && pick(e.clientX, e.currentTarget)}
        style={{ touchAction: 'pan-y' }}
      >
        {t.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={width - PAD.right} y1={Y(v)} y2={Y(v)} className="grid" />
            <text x={PAD.left - 6} y={Y(v) + 4} textAnchor="end" className="axis">
              {short(v)}
            </text>
          </g>
        ))}
        <text x={PAD.left} y={H - 4} className="axis">
          {pts[0].label}
        </text>
        {pts.length > 1 && (
          <text x={width - PAD.right} y={H - 4} textAnchor="end" className="axis">
            {pts.at(-1)!.label}
          </text>
        )}
        <line x1={X(pts[si].x)} x2={X(pts[si].x)} y1={PAD.top} y2={PAD.top + ih} className="crosshair" />
        <path d={path} className="line" />
        {pts.map((p, i) => (
          <circle key={i} cx={X(p.x)} cy={Y(p.y)} r={i === si ? 5 : pts.length > 40 ? 0 : 3} className="dot" />
        ))}
      </svg>
    </div>
  );
}

/** Bars from zero, one per bucket (e.g. week). Tap a bar to read it; the latest is shown by default. */
export function BarChart({ bars, unit }: { bars: Point[]; unit: string }) {
  const [ref, width] = useWidth();
  const [sel, setSel] = useState<number | null>(null);
  const si = sel ?? bars.length - 1;
  const t = ticks(0, Math.max(1, ...bars.map((b) => b.y)));
  const top = t.at(-1)!;
  const iw = width - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const slot = iw / Math.max(1, bars.length);
  const bw = Math.max(4, slot - 2); // 2px gap between bars
  const Y = (y: number) => PAD.top + ih - (y / top) * ih;

  return (
    <div ref={ref} className="chart">
      <Readout p={bars[si]} unit={unit} />
      <svg width={width} height={H}>
        {t.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={width - PAD.right} y1={Y(v)} y2={Y(v)} className="grid" />
            <text x={PAD.left - 6} y={Y(v) + 4} textAnchor="end" className="axis">
              {short(v)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x = PAD.left + i * slot + (slot - bw) / 2;
          const h = Math.max(0, PAD.top + ih - Y(b.y));
          const r = Math.min(4, bw / 2, h);
          return (
            <g key={i} onClick={() => setSel(i)}>
              {/* Taller invisible hit target than the bar itself. */}
              <rect x={PAD.left + i * slot} y={PAD.top} width={slot} height={ih} fill="transparent" />
              {h > 0 && (
                <path
                  className={`bar ${i === si ? 'on' : ''}`}
                  d={`M${x},${PAD.top + ih}V${PAD.top + ih - h + r}q0,-${r} ${r},-${r}h${bw - 2 * r}q${r},0 ${r},${r}V${PAD.top + ih}Z`}
                />
              )}
            </g>
          );
        })}
        <text x={PAD.left} y={H - 4} className="axis">
          {bars[0]?.label}
        </text>
        <text x={width - PAD.right} y={H - 4} textAnchor="end" className="axis">
          {bars.at(-1)?.label}
        </text>
      </svg>
    </div>
  );
}
