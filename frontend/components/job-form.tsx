"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Check, LoaderCircle } from "lucide-react";
import { EMPTY_JOB, EXAMPLE_JOB, predict, readDraft, saveDraft, saveResult, type JobInput } from "@/lib/api";

const TYPES = ["Full-time", "Part-time", "Contract", "Temporary", "Other"];
const LEVELS = ["Not Applicable", "Internship", "Entry level", "Associate", "Mid-Senior level", "Director", "Executive"];
const AREAS = [
  { name: "company_profile", label: "About the company", rows: 4 },
  { name: "requirements", label: "Requirements", rows: 4 },
  { name: "benefits", label: "Benefits", rows: 3 },
] as const;
const TICKS = [
  { name: "has_company_logo", label: "The ad shows a company logo" },
  { name: "has_questions", label: "The application asks screening questions" },
  { name: "telecommuting", label: "Remote work is offered" },
] as const;
const DETAILS = [
  ["title", "Job title"], ["description", "Description"], ["company_profile", "About the company"], ["requirements", "Requirements"],
  ["benefits", "Benefits"], ["salary_range", "Salary"], ["employment_type", "Employment type"], ["required_experience", "Experience level"],
] as const;

function useJobForm(initial: JobInput) {
  const router = useRouter();
  const [job, setJob] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (patch: Partial<JobInput>) => setJob((old) => ({ ...old, ...patch }));
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      saveResult({ job, result: await predict(job) });
      router.push("/results");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  return { job, set, busy, error, submit };
}

/** The short form on the front page: a title and the text of the ad. */
export function QuickCheck() {
  const { job, set, busy, error, submit } = useJobForm(EMPTY_JOB);
  return (
    <form onSubmit={submit} className="space-y-4 rounded-[2rem] bg-card p-5 shadow-float sm:p-7">
      <h2 className="text-2xl sm:text-[1.7rem]">Check a job ad</h2>
      <TitleAndText job={job} set={set} rows={6} />
      <Problem text={error} />
      <Submit busy={busy} className="w-full text-xl" />
      <p className="flex flex-wrap justify-between gap-x-4 text-base">
        <button type="button" onClick={() => set(EXAMPLE_JOB)} className="inline-link">Use a made-up example</button>
        <Link href="/analyze" onClick={() => saveDraft(job)} className="inline-link">Add more details</Link>
      </p>
    </form>
  );
}

const noSubscribe = () => () => {};

/** The full form, filled from a draft when the visitor came from another page. */
export function FullCheck() {
  const draft = useSyncExternalStore(noSubscribe, readDraft, () => null);
  return <FullForm key={draft ?? "empty"} initial={draft ? { ...EMPTY_JOB, ...JSON.parse(draft) } : EMPTY_JOB} />;
}

function FullForm({ initial }: { initial: JobInput }) {
  const { job, set, busy, error, submit } = useJobForm(initial);
  const given = DETAILS.filter(([name]) => job[name]?.trim()).length;
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <form onSubmit={submit} className="card space-y-6">
        <TitleAndText job={job} set={set} rows={9} />
        {AREAS.map((a) => (
          <Field key={a.name} id={a.name} label={a.label}>
            <textarea id={a.name} rows={a.rows} maxLength={20000} className="field" value={job[a.name]} onChange={(e) => set({ [a.name]: e.target.value })} />
          </Field>
        ))}
        <div className="grid gap-5 sm:grid-cols-3">
          <Field id="salary_range" label="Salary">
            <input id="salary_range" maxLength={100} placeholder="15,000-20,000 birr" className="field" value={job.salary_range} onChange={(e) => set({ salary_range: e.target.value })} />
          </Field>
          <Choice id="employment_type" label="Employment type" options={TYPES} value={job.employment_type} onChange={(v) => set({ employment_type: v })} />
          <Choice id="required_experience" label="Experience level" options={LEVELS} value={job.required_experience} onChange={(v) => set({ required_experience: v })} />
        </div>
        <fieldset>
          <legend className="mb-1 font-semibold">Tick what applies</legend>
          {TICKS.map((c) => (
            <label key={c.name} className="flex min-h-11 items-center gap-3">
              <input type="checkbox" className="size-6 accent-cobalt" checked={job[c.name]} onChange={(e) => set({ [c.name]: e.target.checked })} /> {c.label}
            </label>
          ))}
        </fieldset>
        <Problem text={error} />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Submit busy={busy} />
          <button type="button" onClick={() => set(EXAMPLE_JOB)} className="inline-link">Use a made-up example</button>
        </div>
      </form>
      <aside className="tile bg-sun lg:sticky lg:top-28">
        <h2 className="text-2xl sm:text-3xl">{given} of {DETAILS.length} details</h2>
        <div aria-hidden className="mt-4 h-3 rounded-full bg-white/60"><div className="h-full rounded-full bg-ink transition-[width]" style={{ width: `${(given / DETAILS.length) * 100}%` }} /></div>
        <ul className="mt-5 space-y-2">
          {DETAILS.map(([name, label]) => {
            const done = Boolean(job[name]?.trim());
            return (
              <li key={name} className={`flex items-center gap-2.5 ${done ? "font-semibold" : ""}`}>
                <span aria-hidden className={`grid size-6 place-items-center rounded-full ${done ? "bg-ink text-white" : "border-2 border-ink/50"}`}>{done && <Check className="size-3.5" strokeWidth={3} />}</span>
                {label}<span className="sr-only">{done ? ", included" : ", empty"}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-5">If the ad leaves something out, leave it empty here too. Missing details are part of the estimate.</p>
      </aside>
    </div>
  );
}

type Edit = { job: JobInput; set: (patch: Partial<JobInput>) => void };

function TitleAndText({ job, set, rows }: Edit & { rows: number }) {
  return (
    <>
      <Field id="title" label="Job title">
        <input id="title" required minLength={2} maxLength={300} className="field" value={job.title} onChange={(e) => set({ title: e.target.value })} />
      </Field>
      <Field id="description" label="Text of the ad" hint="At least 30 characters">
        <textarea id="description" required minLength={30} maxLength={20000} rows={rows} aria-describedby="description-hint" className="field" value={job.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>
    </>
  );
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 flex justify-between gap-3">
        <label htmlFor={id} className="font-semibold">{label}</label>
        {hint && <span id={`${id}-hint`} className="text-sm text-muted">{hint}</span>}
      </p>
      {children}
    </div>
  );
}

function Choice({ id, label, options, value, onChange }: {
  id: string; label: string; options: string[]; value: string | null; onChange: (value: string | null) => void;
}) {
  return (
    <Field id={id} label={label}>
      <select id={id} className="field h-[3.4rem]" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">Not stated</option>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </Field>
  );
}

function Problem({ text }: { text: string }) {
  return text ? <p role="alert" className="rounded-2xl border-2 border-fraud bg-white p-4">{text}</p> : null;
}

function Submit({ busy, className = "" }: { busy: boolean; className?: string }) {
  return (
    <button type="submit" disabled={busy} className={`btn btn-primary ${className}`}>
      {busy && <LoaderCircle aria-hidden className="size-5 animate-spin" />}{busy ? "Checking…" : "Check this ad"}
    </button>
  );
}
