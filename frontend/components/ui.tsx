import Image, { type StaticImageData } from "next/image";
import type { ReactNode } from "react";

export function PageHeader({ title, art, children }: { title: string; art: StaticImageData; children: ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-6 pt-14 pb-10 sm:pt-20">
      <div className="max-w-3xl">
        <h1>{title}</h1>
        <p className="mt-5 max-w-2xl text-lg text-muted sm:text-xl">{children}</p>
      </div>
      <Image src={art} alt="" priority sizes="220px" className="bob hidden w-44 shrink-0 md:block lg:w-56" />
    </header>
  );
}

export function Panel({ title, note, children, className = "" }: {
  title: string; note?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      <h2 className="text-2xl sm:text-3xl">{title}</h2>
      {note && <p className="mt-2 max-w-prose text-muted">{note}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}
