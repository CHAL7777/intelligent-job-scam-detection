export type Direction = "fraud" | "legitimate";
export type RiskLevel = "low" | "medium" | "high";

export interface Metrics {
  accuracy: number;
  precision_fraud: number;
  recall_fraud: number;
  f1_fraud: number;
  roc_auc: number;
  pr_auc: number;
  threshold: number;
  confusion_matrix: [[number, number], [number, number]];
}

export interface ModelInfo {
  model_name: string;
  model_version: string;
  trained_on: string;
  dataset: { name: string; rows: number; fraud: number; train: number; test: number; features: number };
  thresholds: { review: number; high: number };
  metrics: Metrics;
  metrics_high_threshold: Metrics;
  metrics_unseen_descriptions: Metrics & { rows: number; removed: number };
  metrics_with_checks: Omit<Metrics, "roc_auc" | "pr_auc">;
  baseline_v0_1: Metrics;
  traits: { label: string; scam_share: number; legitimate_share: number }[];
  check_rates: { id: string; title: string; severity: "critical" | "warning"; scam_ads: number; legitimate_ads: number }[];
  comparison: { name: string; cv_pr_auc_mean: number; cv_pr_auc_std: number; test: Metrics }[];
  curves: { roc: { fpr: number; tpr: number }[]; pr: { recall: number; precision: number }[] };
  global_importance: { feature: string; label: string; importance: number; direction: Direction }[];
  disclaimer: string;
}

export interface JobInput {
  title: string;
  description: string;
  company_profile: string;
  requirements: string;
  benefits: string;
  salary_range: string;
  employment_type: string | null;
  required_experience: string | null;
  telecommuting: boolean;
  has_company_logo: boolean;
  has_questions: boolean;
}

export interface RedFlag {
  id: string;
  severity: "critical" | "warning";
  title: string;
  advice: string;
  quotes: { before: string; match: string; after: string }[];
}

export interface Prediction {
  prediction: "likely_legitimate" | "potentially_fraudulent";
  risk_level: RiskLevel;
  probabilities: { fraudulent: number; legitimate: number };
  thresholds: { review: number; high: number };
  factors: { feature: string; label: string; contribution: number; direction: Direction }[];
  red_flags: RedFlag[];
  raised_by_checks: boolean;
  limited_text: boolean;
  model_name: string;
  model_version: string;
  disclaimer: string;
}

const MODEL_NAMES: Record<string, string> = {
  logistic_regression: "Logistic Regression",
  logistic_regression_light: "Logistic Regression, light penalty",
  naive_bayes: "Naive Bayes",
  random_forest: "Random Forest",
  gradient_boosting: "Gradient Boosting",
};
export const modelLabel = (name: string) => MODEL_NAMES[name] ?? name;
export const pct = (value: number, digits = 1) => `${(value * 100).toFixed(digits)}%`;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    throw new Error("Could not reach the server. Check your connection and try again.");
  }
  const body = await res.json().catch(() => null);
  if (res.ok && body) return body as T;
  if (body?.error) {
    const { message, fields } = body.error as { message: string; fields: { field: string; message: string }[] };
    throw new Error(fields.length ? fields.map((f) => `${f.field.replaceAll("_", " ")}: ${f.message}`).join(". ") : message);
  }
  throw new Error("The prediction API is not responding. Start it with: uvicorn backend.main:app --port 8000");
}

export const getModelInfo = () => request<ModelInfo>("/model-info");
export const predict = (job: JobInput) =>
  request<Prediction>("/predict", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(job),
  });

export const EMPTY_JOB: JobInput = {
  title: "", description: "", company_profile: "", requirements: "", benefits: "", salary_range: "",
  employment_type: null, required_experience: null, telecommuting: false, has_company_logo: false, has_questions: false,
};
// Invented text, for trying the tool out.
export const EXAMPLE_JOB: JobInput = {
  ...EMPTY_JOB,
  title: "Data Entry Clerk - Work From Home",
  description:
    "Earn 60,000 birr weekly working from home. No experience needed, we train you. A small registration fee secures your position. " +
    "Send your bank account details to our manager on WhatsApp and start today.",
  requirements: "Computer with internet access. Must be 18 or older.",
};

// Drafts and results live in this browser tab only; the server does not store ads.
export interface SavedResult { job: JobInput; result: Prediction }
const RESULT = "result-v2";
const DRAFT = "draft-v2";
export const saveResult = (value: SavedResult) => sessionStorage.setItem(RESULT, JSON.stringify(value));
export const readResult = () => sessionStorage.getItem(RESULT);
export const saveDraft = (job: JobInput) => sessionStorage.setItem(DRAFT, JSON.stringify(job));
export const readDraft = () => sessionStorage.getItem(DRAFT);
export const clearDraft = () => sessionStorage.removeItem(DRAFT);
