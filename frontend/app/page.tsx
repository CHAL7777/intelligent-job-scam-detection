"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import bait from "@/art/bait.webp";
import fishCoral from "@/art/fish-coral.webp";
import fishSun from "@/art/fish-sun.webp";
import fishWorried from "@/art/fish-worried.webp";
import lifering from "@/art/lifering.webp";
import magnifier from "@/art/magnifier.webp";
import waves from "@/art/waves.webp";
import { TraitBars } from "@/components/charts";
import { QuickCheck } from "@/components/job-form";
import { WithModelInfo } from "@/components/model-info";
import type { ModelInfo } from "@/lib/api";

export default function Home() {
  return (
    <>
      <section className="relative isolate -mt-20 overflow-hidden bg-linear-to-b from-[#a9cdff] via-sky to-page pt-20">
        <Image src={waves} alt="" priority sizes="(min-width: 768px) 110vw, 230vw"
          className="drift absolute -bottom-2 left-1/2 -z-10 h-auto w-[230vw] max-w-none -translate-x-1/2 md:w-[112vw]" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-28 bg-linear-to-t from-deep to-transparent" />
        <div className="wrap relative grid gap-x-8 pt-12 pb-20 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_27rem] lg:pb-28">
          <div className="relative lg:min-h-[41rem]">
            <h1 className="relative z-10 text-[4rem] sm:text-[6.5rem] lg:text-[7.4rem]">Don’t take<br />the bait</h1>
            <p className="relative z-10 mt-5 max-w-[11.5rem] text-lg font-medium sm:max-w-xs sm:text-xl">
              Paste a job ad. See if it looks like a scam, and which words give it away.
            </p>
            <div className="sway absolute -top-32 -right-3 w-36 sm:-top-36 sm:right-4 sm:w-56 lg:-right-2 lg:w-[19rem]">
              <div aria-hidden className="ml-[68.9%] h-24 w-[1.5%] bg-white lg:h-0" />
              <Image src={bait} alt="" priority sizes="(min-width: 1024px) 310px, 230px" className="w-full" />
            </div>
            <Image src={fishSun} alt="" sizes="260px" className="bob absolute bottom-6 left-0 hidden w-60 lg:block" />
          </div>
          <div className="relative z-10 mt-14 self-start lg:mt-4"><QuickCheck /></div>
        </div>
      </section>
      <section className="relative overflow-hidden bg-deep pt-6 pb-24">
        <div className="wrap"><WithModelInfo>{(info) => <Bento info={info} />}</WithModelInfo></div>
      </section>
      <section className="wrap relative pt-24">
        <div className="tile grid items-center gap-8 bg-mint sm:p-12 md:grid-cols-[minmax(0,1fr)_18rem]">
          <div>
            <h2>Three habits that keep you safe</h2>
            <ol className="mt-7 space-y-5">
              {HABITS.map(([title, text], i) => (
                <li key={title} className="flex gap-4">
                  <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-ink font-display text-lg font-bold text-white">{i + 1}</span>
                  <div><h3>{title}</h3><p>{text}</p></div>
                </li>
              ))}
            </ol>
          </div>
          <Image src={lifering} alt="" sizes="290px" className="bob mx-auto w-56 md:w-full" />
        </div>
      </section>
    </>
  );
}

const HABITS = [
  ["Look the company up yourself", "Find its official website and check that the same job is listed there."],
  ["Reply through that website", "Not through the number, email or link in the ad."],
  ["Never pay to get a job", "No fees, no training kits, no cashing cheques for someone."],
];

function Bento({ info }: { info: ModelInfo }) {
  const [[honestOk, falseAlarms], [missed, caught]] = info.metrics.confusion_matrix;
  return (
    <>
      <h2 className="max-w-3xl text-4xl text-white sm:text-6xl">Tested on {info.dataset.test.toLocaleString("en")} real job ads</h2>
      <div className="mt-10 grid gap-5 lg:grid-cols-12">
        <div className="tile bg-white lg:col-span-7">
          <p className="font-display text-6xl leading-none font-extrabold tracking-tight sm:text-8xl">{caught}<span className="ml-3 text-3xl text-muted sm:text-4xl">of {caught + missed}</span></p>
          <h3 className="mt-3">scams caught</h3>
          <div aria-hidden className="mt-6 flex flex-wrap gap-1.5">
            {Array.from({ length: caught + missed }, (_, i) => (
              <span key={i} className={`size-3.5 rounded-full ${i < caught ? "bg-fraud" : "border-2 border-fraud"}`} />
            ))}
          </div>
          <p className="mt-5 max-w-md text-muted">Each dot is one scam. The {missed} hollow ones got away, so a low score is never a guarantee.</p>
        </div>
        <div className="tile min-h-80 bg-coral max-sm:pb-44 lg:col-span-5">
          <p className="font-display text-6xl leading-none font-extrabold tracking-tight sm:text-8xl">{falseAlarms}</p>
          <h3 className="mt-3 max-w-[14rem]">honest ads flagged by mistake</h3>
          <p className="mt-2 max-w-[13rem]">Out of {(honestOk + falseAlarms).toLocaleString("en")}. A warning means “check first”.</p>
          <Image src={fishWorried} alt="" sizes="260px" className="bob absolute right-3 bottom-3 w-44 sm:right-5 sm:bottom-5 sm:w-60" />
        </div>
        <div className="tile bg-sun pb-52 lg:col-span-5">
          <h3 className="text-3xl font-extrabold tracking-tight">It shows you the words</h3>
          <blockquote className="mt-5 rounded-3xl bg-white p-5 text-lg shadow-card">
            “A small <mark>registration fee</mark> secures your position.”
          </blockquote>
          <p className="mt-3 text-sm">Example of a warning sign</p>
          <Image src={magnifier} alt="" sizes="240px" className="bob absolute -right-4 -bottom-8 w-56" />
        </div>
        <div className="tile bg-white lg:col-span-7">
          <h3 className="text-3xl font-extrabold tracking-tight">What scam ads leave out</h3>
          <p className="mt-2 mb-6 text-muted">Share of ads with each trait, from {info.dataset.rows.toLocaleString("en")} ads posted in 2012–2014.</p>
          <TraitBars traits={info.traits} top={4} />
        </div>
        <div className="tile flex flex-wrap items-center gap-x-8 gap-y-5 bg-cobalt text-white lg:col-span-12">
          <Image src={fishCoral} alt="" sizes="150px" className="w-32" />
          <p className="flex-1 basis-72 font-display text-2xl leading-snug font-bold sm:text-3xl">Curious how it decides, or how often it is wrong?</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/explainability" className="btn bg-sun text-ink hover:bg-white">How it decides <ArrowRight aria-hidden className="size-5" /></Link>
            <Link href="/performance" className="btn bg-white text-ink hover:bg-sun">All test results</Link>
          </div>
        </div>
      </div>
    </>
  );
}
