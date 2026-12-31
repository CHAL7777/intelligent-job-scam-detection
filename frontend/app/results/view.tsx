"use client";

import Image from "next/image";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { useSyncExternalStore } from "react";
import { DirectionLegend, FactorBars } from "@/components/charts";
import { LEVELS, RiskRibbon, Verdict } from "@/components/risk";
import { Panel } from "@/components/ui";
import { clearDraft, modelLabel, readResult, saveDraft, type RedFlag, type RiskLevel, type SavedResult } from "@/lib/api";

const MEANING: Record<RiskLevel, string> = {
  low: "This ad does not look like the scams the model has seen. Still check the employer before you share personal details.",
  medium: "This ad shares some traits with known scams. Verify the employer yourself before you reply.",
  high: "This ad closely resembles known scams. Do not send money, bank details or ID until you have verified the employer.",
};
const RAISED = "This ad asks for something real employers do not ask for in an ad. Verify the employer yourself before you reply.";
const STEPS = [
  ["Find the company yourself", "Look up its official website and see whether the same job is listed there."],
  ["Use contact details from that site", "Do not rely on the phone number, email or link in the ad."],
  ["Never pay to get a job", "That includes fees, training, equipment, and cashing cheques for someone."],
  ["Report it if it looks fake", "Tell the job board and your local consumer protection or police service."],
];
const noSubscribe = () => () => {};

export function ResultView() {
  const raw = useSyncExternalStore(noSubscribe, readResult, () => undefined);
  if (raw === undefined) return null;
  if (raw === null) {
    return (
      <div className="wrap space-y-6 pt-20">
        <h1>No result yet</h1>
        <p className="text-lg text-muted">Check an ad and its result will appear here.</p>
        <Link href="/analyze" className="btn btn-primary">Check an ad</Link>
      </div>
    );
  }
  const { job, result } = JSON.parse(raw) as SavedResult;
  const { panel, art } = LEVELS[result.risk_level];
  return (
    <div className="wrap pt-10 sm:pt-14">
      <section className={`relative rounded-[2.5rem] p-6 sm:p-12 ${panel}`}>
        <Image src={art} alt="" priority sizes="(min-width: 640px) 300px, 90px"
          className={`absolute ${result.risk_level === "high" ? "sway -top-8 right-3 w-20 sm:-top-28 sm:right-14 sm:w-52" : "bob -top-5 right-2 w-16 sm:top-10 sm:right-12 sm:w-52 lg:w-64"}`} />
        <Verdict level={result.risk_level} />
        <div className="mt-8 max-w-xl sm:max-md:pr-56">
          <p className="max-sm:pr-14">Result for <strong className="break-words">{job.title}</strong></p>
          <p className="mt-3 text-xl leading-snug font-medium sm:text-2xl">{result.raised_by_checks ? RAISED : MEANING[result.risk_level]}</p>
          {result.raised_by_checks && <p className="mt-3">The model alone scored this ad low. The warning sign below raised it to medium.</p>}
          {result.limited_text && <p className="mt-3">There is little text here that the model recognises, so the score is less reliable. Add more of the ad if you can.</p>}
        </div>
        <div className="relative mt-9 rounded-[2rem] bg-card p-5 shadow-card sm:p-8">
          <RiskRibbon result={result} />
          <p className="mt-4 text-muted">The score shows how strongly the ad resembles past scams. It is not the chance that this ad is one.</p>
        </div>
      </section>

      <section className="mt-20">
        <h2>{result.red_flags.length ? "Warning signs in the ad" : "No warning phrases found"}</h2>
        {result.red_flags.length ? (
          <ul className="mt-8 grid gap-5 md:grid-cols-2">{result.red_flags.map((f) => <Flag key={f.id} flag={f} />)}</ul>
        ) : (
          <p className="mt-4 max-w-2xl text-lg text-muted">
            We looked for requests for money or bank details, chat-app contact, free email addresses, shortened links and unusual pay. Finding none does not prove the ad is safe.
          </p>
        )}
      </section>

      <div className="mt-20 grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title="What moved the score" note="Longer bars mattered more. These are patterns from past ads, not evidence about this employer.">
          <DirectionLegend />
          <FactorBars signed items={result.factors.map((f) => ({ key: f.feature, label: f.label, value: f.contribution, direction: f.direction }))} />
        </Panel>
        <section className="tile bg-deep text-white">
          <h2 className="text-2xl sm:text-3xl">Before you reply</h2>
          <ol className="mt-6 space-y-5">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="flex gap-4">
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-sun font-display font-bold text-ink">{i + 1}</span>
                <div><h3 className="text-lg">{title}</h3><p className="text-[#d3dcff]">{text}</p></div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <div className="mt-12 flex flex-wrap gap-3">
        <Link href="/analyze" onClick={clearDraft} className="btn btn-primary">Check another ad</Link>
        <Link href="/analyze" onClick={() => saveDraft(job)} className="btn btn-quiet">Edit this ad</Link>
      </div>
      <p className="mt-6 max-w-3xl text-sm text-muted">{result.disclaimer} Model: {modelLabel(result.model_name)}, version {result.model_version}.</p>
    </div>
  );
}

function Flag({ flag }: { flag: RedFlag }) {
  return (
    <li className="card md:last:odd:col-span-2">
      <h3 className="flex items-center gap-3 text-2xl">
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-coral"><TriangleAlert className="size-5" strokeWidth={2.5} /></span>
        {flag.title}
      </h3>
      {flag.quotes.map((q, i) => (
        <blockquote key={i} className="mt-4 rounded-2xl bg-tint px-5 py-4 text-lg break-words">{q.before}<mark>{q.match}</mark>{q.after}</blockquote>
      ))}
      <p className="mt-4 text-muted">{flag.advice}</p>
    </li>
  );
}
