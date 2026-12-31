import type { Metadata } from "next";
import { ResultView } from "./view";

export const metadata: Metadata = { title: "Result" };

export default function Page() {
  return <ResultView />;
}
