import { CircleAlert, CircleCheck, OctagonAlert } from "lucide-react";
import bobber from "@/art/bobber.webp";
import hook from "@/art/hook.webp";
import lifering from "@/art/lifering.webp";
import type { Prediction, RiskLevel } from "@/lib/api";

/** Each level has its own colour and object: life ring, float, hook. */
export const LEVELS = {
  low: { title: "Low risk", Icon: CircleCheck, panel: "bg-mint", art: lifering },
  medium: { title: "Medium risk", Icon: CircleAlert, panel: "bg-sun", art: bobber },
  high: { title: "High risk", Icon: OctagonAlert, panel: "bg-coral", art: hook },
} satisfies Record<RiskLevel, unknown>;

export function Verdict({ level }: { level: RiskLevel }) {
  const { title, Icon } = LEVELS[level];
  return (
    <div className="verdict">
      <h1 className="flex items-center gap-2.5 text-3xl whitespace-nowrap sm:gap-4 sm:text-6xl"><Icon aria-hidden className="size-8 shrink-0 sm:size-13" strokeWidth={2.5} /> {title}</h1>
    </div>
  );
}

const BAND = 40; // height of the ribbon
const DROP = 20; // how far it steps down at each fold
const FOLD = 26; // width of the shaded fold, ending at the threshold
const TAIL = 40; // cut tail after 100

/** The score on a ribbon that folds where medium and high risk begin. */
export function RiskRibbon({ result }: { result: Prediction }) {
  const score = result.probabilities.fraudulent * 100;
  const shown = score < 1 ? "<1" : score > 99 ? ">99" : String(Math.round(score));
  const a = result.thresholds.review * 1000, b = result.thresholds.high * 1000;
  const width = 1000 + TAIL, height = BAND + 2 * DROP;
  const left = (value: number) => `${(value / width) * 100}%`;
  const band = (from: number, to: number, top: number) => `M${from} ${top}H${to}V${top + BAND}H${from}Z`;
  const fold = (at: number, top: number) => `M${at - FOLD} ${top}L${at} ${top + DROP}V${top + DROP + BAND}L${at - FOLD} ${top + BAND}Z`;
  const high = 2 * DROP;
  const medium = Math.round(a / 10), severe = Math.round(b / 10);
  return (
    <figure aria-label={`Score ${shown} out of 100. Medium risk starts at ${medium}, high risk at ${severe}.`}>
      <div aria-hidden className="relative pt-11">
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="block h-24 w-full">
          <path fill="#16b981" d={band(0, a - FOLD + 0.5, 0)} />
          <path fill="#0a7a55" d={fold(a, 0)} />
          <path fill="#ffc21f" d={band(a - 0.5, b - FOLD + 0.5, DROP)} />
          <path fill="#b57f00" d={fold(b, DROP)} />
          <path fill="#f4512c" d={`M${b - 0.5} ${high}H${width}L${width - 22} ${high + BAND / 2}L${width} ${height}H${b - 0.5}Z`} />
        </svg>
        <div className="pin absolute inset-y-0 -translate-x-1/2" style={{ left: left(Math.min(98, Math.max(3, score)) * 10) }}>
          <span className="block rounded-full bg-ink px-3.5 py-0.5 text-center font-display text-xl font-bold text-white">{shown}</span>
          <span className="mx-auto block h-[calc(100%-2rem)] w-1.5 rounded-b-full bg-ink ring-2 ring-white" />
        </div>
      </div>
      <div aria-hidden className="relative mt-2 h-5 text-sm font-semibold whitespace-nowrap text-muted">
        <span>Low</span>
        <span className="absolute" style={{ left: left(a) }}>Medium {medium}+</span>
        <span className="absolute" style={{ left: left(b) }}>High {severe}+</span>
      </div>
    </figure>
  );
}
