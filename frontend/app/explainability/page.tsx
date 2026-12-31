"use client";

import Image from "next/image";
import fish from "@/art/fish-coral.webp";
import magnifier from "@/art/magnifier.webp";
import { DirectionLegend, FactorBars } from "@/components/charts";
import { WithModelInfo } from "@/components/model-info";
import { PageHeader, Panel } from "@/components/ui";

const STAGES = [
  ["Clean the text", "HTML and formatting leftovers are removed. Links, emails and phone numbers become neutral markers.", "bg-sky"],
  ["Turn it into features", "Words and word pairs, plus facts such as a missing logo, an empty company profile or the experience level.", "bg-sun"],
  ["Score it", "The model adds up what each feature contributes and gives a score from 0 to 100.", "bg-mint"],
  ["Look for warning phrases", "Eight fixed checks search for things like upfront fees. A serious one lifts a low result to medium.", "bg-coral"],
];

export default function Page() {
  return (
    <div className="wrap">
      <PageHeader title="How it decides" art={magnifier}>
        Two things work side by side: a model that learned from past ads, and fixed checks for phrases a person can verify.
      </PageHeader>
      <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {STAGES.map(([title, text, color], i) => (
          <li key={title} className={`tile ${color}`}>
            <span aria-hidden className="font-display text-5xl font-extrabold">{i + 1}</span>
            <h2 className="mt-3 text-2xl sm:text-2xl">{title}</h2>
            <p className="mt-2">{text}</p>
          </li>
        ))}
      </ol>
      <div className="mt-5">
        <WithModelInfo>
          {(info) => (
            <div className="space-y-5">
              <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)]">
                <Panel title="What the model weighs most" note="Average effect on the score across 300 test ads (mean SHAP value). Words in quotes come from the ad text. Colour shows the effect when the feature is present or high.">
                  <DirectionLegend />
                  <FactorBars items={info.global_importance.slice(0, 15).map((f) => ({ key: f.feature, label: f.label, value: f.importance, direction: f.direction }))} />
                </Panel>
                <section className="tile bg-deep text-white lg:sticky lg:top-28 lg:pb-64">
                  <h2 className="text-2xl sm:text-3xl">Reading it fairly</h2>
                  <ul className="mt-6 space-y-4 text-[#d3dcff]">
                    <li>A feature is a pattern, not a cause. Honest employers also post ads without a logo.</li>
                    <li>Some words reflect particular companies in the 2012–2014 data and may mean little today.</li>
                    <li>Related features share credit, so one word’s bar can understate its topic.</li>
                    <li>Missing a logo or company profile raises the score, which can be unfair to small employers.</li>
                  </ul>
                  <Image src={fish} alt="" sizes="260px" className="bob absolute right-6 bottom-6 hidden w-52 lg:block" />
                </section>
              </div>
              <Panel title="The eight phrase checks" note={`How many of the ${info.dataset.rows.toLocaleString("en")} dataset ads each check flags. They almost never flag honest ads. These old scams rarely used such phrases either, so the data cannot show how many modern scams the checks would catch.`}>
                <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Phrase checks">
                  <table className="w-full min-w-[34rem]">
                    <thead><tr className="border-b border-line text-left text-muted">
                      <th scope="col" className="py-2 pr-4 font-medium">Check</th><th scope="col" className="py-2 pr-4 font-medium">Effect</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Scams</th><th scope="col" className="py-2 text-right font-medium">Honest ads</th>
                    </tr></thead>
                    <tbody>{info.check_rates.map((c) => (
                      <tr key={c.id} className="border-b border-line last:border-0">
                        <th scope="row" className="py-3 pr-4 text-left font-normal">{c.title}</th>
                        <td className="py-3 pr-4 text-muted">{c.severity === "critical" ? "Lifts low to medium" : "Shown as a warning"}</td>
                        <td className="py-3 pr-4 text-right tabular-nums">{c.scam_ads}</td><td className="py-3 text-right tabular-nums">{c.legitimate_ads}</td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </Panel>
            </div>
          )}
        </WithModelInfo>
      </div>
    </div>
  );
}
