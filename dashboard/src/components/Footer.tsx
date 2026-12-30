import { Link } from "react-router-dom";

const DOCS_URL = `${import.meta.env.VITE_API_URL}/docs.md`;

export function Footer() {
  return (
    <footer className="border-t border-border py-12 px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 items-start">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-primary/10 flex items-center justify-center">
              <img src="/logo.svg" alt="Telemetry" className="h-5 w-5" />
            </div>
            <Link to="/" className="text-base font-semibold text-foreground tracking-tight">
              Telemetry
            </Link>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Product</span>
            <a
              href="https://github.com/atharvdange618/Telemetry"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              GitHub
            </a>
            <a
              href={DOCS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Documentation
            </a>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-1">Legal</span>
            <Link
              to="/privacy"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Privacy Policy
            </Link>
            <Link
              to="/terms"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Terms of Service
            </Link>
          </div>

          <div className="text-sm text-muted-foreground md:text-right">
            &copy; {new Date().getFullYear()} Telemetry
          </div>
        </div>
        <p className="mt-8 text-xs text-muted-foreground">
          This product includes GeoLite2 data created by MaxMind, available from{" "}
          <a
            href="https://www.maxmind.com"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4 hover:text-foreground transition-colors"
          >
            https://www.maxmind.com
          </a>
          .
        </p>
      </div>
    </footer>
  );
}
