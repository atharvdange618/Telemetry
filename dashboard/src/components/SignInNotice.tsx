import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

export function SignInNotice({ className }: { className?: string }) {
  return (
    <p className={cn("mt-4 text-sm text-muted-foreground", className)}>
      By signing in, you agree to the{" "}
      <Link to="/terms" className="text-foreground underline underline-offset-4">
        Terms of Service
      </Link>
      . See how Telemetry handles your data in the{" "}
      <Link to="/privacy" className="text-foreground underline underline-offset-4">
        Privacy Policy
      </Link>
      .
    </p>
  );
}
