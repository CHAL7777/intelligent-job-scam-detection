"use client";

import bobber from "@/art/bobber.webp";
import { ComparisonChart, CurveChart } from "@/components/charts";
import { WithModelInfo } from "@/components/model-info";
import { PageHeader, Panel } from "@/components/ui";
import { modelLabel, pct, type Metrics } from "@/lib/api";

export default function Page() {
  return (
    <div className="wrap">
      <PageHeader title="How accurate it is" art={bobber}>
        Every number comes from the saved training run. The model and its thresholds were chosen on training data; the test ads were kept aside for these results.
      </PageHeader>
      <WithModelInfo>
        {(info) => {
          const m = info.metrics;
          const unseen = info.metrics_unseen_descriptions;
          const rows: [string, Metrics][] = [
            ["Medium risk and above", m],
            ["High risk only", info.metrics_high_threshold],
            [`Medium and above, ${unseen.rows.toLocaleString("en")} ads with unseen descriptions`, unseen],
            ["Earlier baseline (v0.1)", info.baseline_v0_1],
          ];
          const models: [string, Metrics][] = info.comparison.map((c) => [modelLabel(c.name), c.test]);
          const fraudShare = (m.confusion_matrix[1][0] + m.confusion_matrix[1][1]) / info.dataset.test;
          return (
            <div className="space-y-5">
              <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <Stat color="bg-mint" label="Recall" value={pct(m.recall_fraud)} note="Scams that were flagged" />
                <Stat color="bg-sun" label="Precision" value={pct(m.precision_fraud)} note="Flags that were scams" />
                <Stat color="bg-coral" label="F1" value={m.f1_fraud.toFixed(3)} note="Balance of the two" />
                <Stat color="bg-sky" label="ROC-AUC" value={m.roc_auc.toFixed(3)} note={`PR-AUC ${m.pr_auc.toFixed(3)}`} />
              </dl>
              <Panel title={`Results on ${info.dataset.test.toLocaleString("en")} held-out ads`}
                note={`The third row leaves out ${unseen.removed} test ads whose description also appears in training.`}>
                <MetricsTable rows={rows} first="Setting" />
              </Panel>
              <div className="grid gap-5 lg:grid-cols-2">
                <Panel title="Precision and recall" note="How many flags stay correct as more scams are caught.">
                  <CurveChart data={info.curves.pr} x="recall" y="precision" xLabel="Recall" yLabel="Precision" baseline={fraudShare}
                    description={`Precision-recall curve, area ${m.pr_auc}`} />
                </Panel>
                <Panel title="ROC curve" note="Scams caught against legitimate ads wrongly flagged.">
                  <CurveChart data={info.curves.roc} x="fpr" y="tpr" xLabel="False positive rate" yLabel="Recall" baseline="diagonal"
                    description={`ROC curve, area ${m.roc_auc}`} />
                </Panel>
              </div>
              <Panel title="Models compared" note="PR-AUC from 5-fold cross-validation on the training ads. Whiskers show one standard deviation. The highest was selected.">
                <ComparisonChart rows={info.comparison} />
                <h3 className="mt-8 mb-2">The same models on the test ads</h3>
                <MetricsTable rows={models} first="Model" />
              </Panel>
            </div>
          );
        }}
      </WithModelInfo>
    </div>
  );
}

function Stat({ label, value, note, color }: { label: string; value: string; note: string; color: string }) {
  return (
    <div className={`tile ${color}`}>
      <dt className="font-semibold">{label}</dt>
      <dd className="mt-1 font-display text-5xl font-extrabold tracking-tight">{value}</dd>
      <dd className="mt-2">{note}</dd>
    </div>
  );
}

function MetricsTable({ rows, first }: { rows: [string, Metrics][]; first: string }) {
  const heads = [first, "Recall", "Precision", "F1", "PR-AUC", "Scams caught", "Scams missed", "False alarms"];
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`Metrics by ${first.toLowerCase()}`}>
      <table className="w-full min-w-[44rem]">
        <thead>
          <tr className="border-b border-line text-muted">
            {heads.map((h, i) => <th key={h} scope="col" className={`py-2 pr-3 font-medium ${i ? "text-right" : "text-left"}`}>{h}</th>)}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map(([name, r]) => {
            const [[, fp], [fn, tp]] = r.confusion_matrix;
            const cells = [pct(r.recall_fraud), pct(r.precision_fraud), r.f1_fraud.toFixed(3), r.pr_auc.toFixed(3), tp, fn, fp];
            return (
              <tr key={name} className="border-b border-line last:border-0">
                <th scope="row" className="py-2.5 pr-3 text-left font-normal">{name}</th>
                {cells.map((c, i) => <td key={i} className="py-2.5 pr-3 text-right">{c}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
