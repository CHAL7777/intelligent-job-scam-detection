import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ModelInfoProvider } from "@/components/model-info";
import { Shell } from "@/components/shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Job Scam Detection", template: "%s · Job Scam Detection" },
  description: "Estimate the scam risk of an online job ad and see what drove the estimate.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ModelInfoProvider>
          <Shell>{children}</Shell>
        </ModelInfoProvider>
      </body>
    </html>
  );
}
