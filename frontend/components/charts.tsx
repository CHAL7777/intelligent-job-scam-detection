"use client";

import { Bar, BarChart, CartesianGrid, ErrorBar, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { modelLabel, type Direction, type ModelInfo } from "@/lib/api";

const INK = "#525c80";
const DARK = "#141a46";
const LINE = "#dbe4f4";
const BLUE = "#3157f5";
const tick = { fill: INK, fontSize: 12 };
const TICKS = [0, 0.25, 0.5, 0.75, 1];
const tooltip = {
  contentStyle: { background: "#fff", border: "none", borderRadius: 14, boxShadow: "0 10px 30px -8px rgb(20 26 70 / 0.3)" },
  labelStyle: { color: INK },
  itemStyle: { color: DARK },
};
const fixed = (v: unknown) => Number(v).toFixed(3);

export function CurveChart({ data, x, y, xLabel, yLabel, baseline, description }: {
  data: Record<string, number>[]; x: string; y: string; xLabel: string; yLabel: string;
  baseline: "diagonal" | number; description: string;
}) {
  const guide = { stroke: INK, strokeDasharray: "4 4", strokeWidth: 1 };
  return (
    <figure aria-label={description}>
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 20, left: 4 }}>
          <CartesianGrid stroke={LINE} vertical={false} />
          <XAxis dataKey={x} type="number" domain={[0, 1]} ticks={TICKS} tick={tick} stroke={LINE}
            label={{ value: xLabel, position: "bottom", offset: 2, fill: INK, fontSize: 12 }} />
          <YAxis domain={[0, 1]} ticks={TICKS} tick={tick} stroke={LINE} width={56}
            label={{ value: yLabel, angle: -90, position: "insideLeft", offset: 8, fill: INK, fontSize: 12, style: { textAnchor: "middle" } }} />
          <Tooltip {...tooltip} formatter={(v) => [fixed(v), yLabel]} labelFormatter={(v) => `${xLabel}: ${fixed(v)}`} />
          {baseline === "diagonal"
            ? <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 1, y: 1 }]} {...guide} />
            : <ReferenceLine y={baseline} {...guide} />}
          <Line dataKey={y} stroke={BLUE} strokeWidth={3} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
      <figcaption className="mt-1 text-sm text-muted">Dashed line: random guessing.</figcaption>
    </figure>
  );
}

export function ComparisonChart({ rows }: { rows: ModelInfo["comparison"] }) {
  const data = [...rows]
    .sort((a, b) => b.cv_pr_auc_mean - a.cv_pr_auc_mean)
    .map((r) => ({ name: modelLabel(r.name), score: r.cv_pr_auc_mean, sd: r.cv_pr_auc_std }));
  return (
    <figure aria-label="Cross-validated PR-AUC by model; the same values are in the table below">
      <ResponsiveContainer width="100%" height={data.length * 44 + 40}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 72, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={LINE} horizontal={false} />
          <XAxis type="number" domain={[0, 1]} ticks={TICKS} tick={tick} stroke={LINE} />
          <YAxis type="category" dataKey="name" tick={tick} stroke={LINE} width={130} />
          <Tooltip {...tooltip} cursor={{ fill: "#f1f5fd" }}
            formatter={(v, _n, item) => [`${fixed(v)} ± ${fixed(item.payload.sd)}`, "PR-AUC"]} />
          <Bar dataKey="score" fill={BLUE} barSize={22} radius={[0, 8, 8, 0]} isAnimationActive={false}>
            <ErrorBar dataKey="sd" direction="x" stroke={DARK} strokeWidth={1.5} width={4} />
            <LabelList dataKey="score" position="right" offset={30} fill={DARK} fontSize={12} formatter={fixed} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}

export function DirectionLegend() {
  return (
    <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
      <li className="flex items-center gap-2"><span aria-hidden className="size-3.5 rounded-full bg-fraud" /> Raises the scam score</li>
      <li className="flex items-center gap-2"><span aria-hidden className="size-3.5 rounded-full bg-legit" /> Lowers the scam score</li>
    </ul>
  );
}

/** Two bars per trait: how common it is in scams and in honest ads. */
export function TraitBars({ traits, top }: { traits: ModelInfo["traits"]; top: number }) {
  const rows = [...traits].sort((a, b) => b.scam_share - b.legitimate_share - (a.scam_share - a.legitimate_share)).slice(0, top);
  return (
    <>
      <ul className="mb-5 flex flex-wrap gap-x-5 gap-y-1 text-muted">
        <li className="flex items-center gap-2"><span aria-hidden className="size-3.5 rounded-full bg-fraud" /> Scams</li>
        <li className="flex items-center gap-2"><span aria-hidden className="size-3.5 rounded-full bg-legit" /> Honest ads</li>
      </ul>
      <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
        {rows.map((r) => (
          <div key={r.label}>
            <dt className="mb-1.5 font-semibold">{r.label}</dt>
            {([["Scams", r.scam_share, "bg-fraud"], ["Honest ads", r.legitimate_share, "bg-legit"]] as const).map(([name, share, color]) => (
              <dd key={name} className="mt-0.5 flex items-center gap-3">
                <span className="sr-only">{name}:</span>
                <span aria-hidden className={`h-5 rounded-r-lg ${color}`} style={{ width: `calc(${share} * (100% - 3.5rem))` }} />
                <span className="font-display font-bold tabular-nums">{Math.round(share * 100)}%</span>
              </dd>
            ))}
          </div>
        ))}
      </dl>
    </>
  );
}

/** Horizontal bars. signed=true shows + and −, with lowering factors left of a centre line. */
export function FactorBars({ items, signed = false }: {
  items: { key: string; label: string; value: number; direction: Direction }[]; signed?: boolean;
}) {
  // A centre line only helps when bars point both ways.
  const split = signed && new Set(items.map((i) => i.direction)).size > 1;
  const max = Math.max(...items.map((i) => Math.abs(i.value)), 1e-9);
  return (
    <ol className="space-y-2">
      {items.map((i) => {
        const fraud = i.direction === "fraud";
        const width = (Math.abs(i.value) / max) * (split ? 50 : 100);
        return (
          <li key={i.key} className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-x-3 sm:grid-cols-[13rem_minmax(0,1fr)_3.5rem]">
            <span className="col-span-2 break-words sm:col-span-1">
              {i.label}<span className="sr-only">, {fraud ? "raises" : "lowers"} the scam score</span>
            </span>
            <span aria-hidden className="relative h-4">
              {split && <span className="absolute inset-y-[-4px] left-1/2 w-px bg-muted/60" />}
              <span className={`absolute inset-y-0 ${fraud ? "bg-fraud" : "bg-legit"} ${split && !fraud ? "rounded-l-md" : "rounded-r-md"}`}
                style={{ width: `${width}%`, ...(split ? (fraud ? { left: "50%" } : { right: "50%" }) : { left: 0 }) }} />
            </span>
            <span className="text-right tabular-nums text-muted">
              {signed ? `${i.value > 0 ? "+" : "−"}${Math.abs(i.value).toFixed(2)}` : i.value.toFixed(3)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
