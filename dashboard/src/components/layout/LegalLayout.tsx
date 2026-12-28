import { useEffect } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { DarkModeToggle } from "@/components/DarkModeToggle";
import { SEO } from "@/components/SEO";
import { OPERATOR } from "@/lib/legal";

interface LegalLayoutProps {
  title: string;
  description: string;
  path: string;
  // ISO date, YYYY-MM-DD.
  updated: string;
  children: ReactNode;
}

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

export function LegalLayout({ title, description, path, updated, children }: LegalLayoutProps) {
  // Links from the landing page footer would otherwise open this page scrolled down.
  useEffect(() => {
    document.documentElement.scrollTop = 0;
  }, [path]);

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SEO title={title} description={description} canonicalPath={path} />
      <header className="sticky top-0 z-10 border-b border-border bg-background">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between px-6 py-3">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <span className="flex items-center justify-center rounded-lg bg-primary/10 p-1.5">
              <img src="/logo.svg" alt="" width={20} height={20} className="h-5 w-5" />
            </span>
            <span className="text-base font-semibold tracking-tight">Telemetry</span>
          </Link>
          <DarkModeToggle />
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="font-heading text-4xl font-bold tracking-tight text-balance">{title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Last updated <time dateTime={updated}>{dateFormat.format(new Date(updated))}</time>
        </p>
        <div className="mt-10 space-y-10 leading-relaxed text-pretty [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4 [&_li]:mt-2 [&_p]:mt-3 [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
          {children}
        </div>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-6 py-6 text-sm text-muted-foreground">
          <Link to="/" className="inline-flex min-h-11 items-center hover:text-foreground">
            Back to homepage
          </Link>
          <a href={`mailto:${OPERATOR.email}`} className="inline-flex min-h-11 items-center break-words hover:text-foreground">
            {OPERATOR.email}
          </a>
        </div>
      </footer>
    </div>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="text-muted-foreground">
      <h2 className="font-heading text-xl font-semibold tracking-tight text-foreground text-balance">{title}</h2>
      {children}
    </section>
  );
}

export function ContactEmail() {
  return (
    <a href={`mailto:${OPERATOR.email}`} className="inline-block max-w-full break-words">
      {OPERATOR.email}
    </a>
  );
}
