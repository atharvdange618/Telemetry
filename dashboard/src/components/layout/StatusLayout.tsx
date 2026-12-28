import type { ReactNode } from "react";
import { Link } from "react-router-dom";

interface StatusLayoutProps {
  label?: string;
  title: string;
  description: string;
  children: ReactNode;
}

// Full-page frame for the not found and error screens.
export function StatusLayout({ label, title, description, children }: StatusLayoutProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="mx-auto w-full max-w-5xl px-6 pt-6">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <span className="flex items-center justify-center rounded-lg bg-primary/10 p-1.5">
            <img src="/logo.svg" alt="" width={20} height={20} className="h-5 w-5" />
          </span>
          <span className="text-base font-semibold tracking-tight">Telemetry</span>
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center px-6 pb-24">
        <div className="max-w-md text-center">
          {label && <p className="mb-3 text-sm font-medium text-primary tabular-nums">{label}</p>}
          <h1 className="font-heading text-3xl font-bold tracking-tight text-balance">{title}</h1>
          <p className="mt-3 text-muted-foreground text-pretty">{description}</p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">{children}</div>
        </div>
      </main>
    </div>
  );
}
