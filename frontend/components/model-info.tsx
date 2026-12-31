"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { getModelInfo, type ModelInfo } from "@/lib/api";

type State = { info?: ModelInfo; error?: string; reload: () => void };
const Context = createContext<State>({ reload: () => {} });

export function ModelInfoProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Omit<State, "reload">>({});
  const load = useCallback(() => {
    getModelInfo().then(
      (info) => setState({ info }),
      (e: Error) => setState({ error: e.message }),
    );
  }, []);
  useEffect(load, [load]);
  const reload = () => {
    setState({});
    load();
  };
  return <Context value={{ ...state, reload }}>{children}</Context>;
}

/** Renders children once the real metrics are loaded; otherwise says what is wrong. */
export function WithModelInfo({ children }: { children: (info: ModelInfo) => ReactNode }) {
  const { info, error, reload } = useContext(Context);
  if (info) return children(info);
  if (!error) return <p role="status" className="card text-muted">Loading model results…</p>;
  return (
    <div role="alert" className="flex flex-col items-start gap-3 card">
      <p className="flex items-center gap-2 font-semibold">
        <TriangleAlert aria-hidden className="size-5 text-fraud" /> Model results are unavailable
      </p>
      <p className="text-muted">{error}</p>
      <button type="button" className="btn btn-quiet" onClick={reload}>
        <RefreshCw aria-hidden className="size-4" /> Try again
      </button>
    </div>
  );
}
