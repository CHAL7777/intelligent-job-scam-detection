"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartNoAxesColumn, Lightbulb, ScanSearch } from "lucide-react";
import type { ReactNode } from "react";

const NAV = [
  { href: "/analyze", label: "Check an ad", Icon: ScanSearch },
  { href: "/explainability", label: "How it decides", Icon: Lightbulb },
  { href: "/performance", label: "Accuracy", Icon: ChartNoAxesColumn },
];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const links = (phone: boolean) =>
    NAV.map(({ href, label, Icon }) => {
      const active = path === href || (href === "/analyze" && path === "/results");
      return (
        <Link key={href} href={href} aria-current={active ? "page" : undefined}
          className={`flex items-center justify-center rounded-full font-semibold transition-colors ${phone ? "min-h-14 flex-1 flex-col text-xs" : "min-h-11 px-5"} ${active ? "bg-sky text-ink" : "text-muted hover:text-ink"}`}>
          {phone && <Icon aria-hidden className="size-5" />}{label}
        </Link>
      );
    });
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="btn btn-primary sr-only z-50 focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      <header className="sticky top-3 z-40 px-3 sm:top-4 sm:px-8">
        <div className="mx-auto flex max-w-[74rem] items-center justify-between rounded-full bg-card py-2 pr-2 pl-5 shadow-card">
          <Link href="/" className="flex min-h-11 items-center gap-2.5 font-display text-xl font-extrabold tracking-tight">
            <Logo /> Job Scam Detection
          </Link>
          <nav aria-label="Main" className="hidden gap-1 md:flex">{links(false)}</nav>
        </div>
      </header>
      <main id="main" className="flex-1">{children}</main>
      <footer className="mt-20 bg-ink pt-10 pb-28 text-white md:pb-10">
        <div className="wrap flex flex-wrap items-center justify-between gap-4">
          <p className="font-display text-xl font-extrabold">Job Scam Detection</p>
          <p className="max-w-xl text-[#c5cff0]">Results are risk estimates for education and research. They do not prove that a job is, or is not, a scam.</p>
        </div>
      </footer>
      <nav aria-label="Main" className="fixed inset-x-3 bottom-3 z-40 flex gap-1 rounded-full bg-card p-1.5 shadow-float md:hidden">{links(true)}</nav>
    </div>
  );
}

function Logo() {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className="size-8">
      <rect width="32" height="32" rx="10" className="fill-cobalt" />
      <path d="M19 6v13a5.5 5.5 0 0 1-11 0v-1.5" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="19" cy="6.5" r="2.6" className="fill-sun" /><path d="M6 19l2.2-4.5 3.3 3.8z" fill="#fff" />
    </svg>
  );
}
