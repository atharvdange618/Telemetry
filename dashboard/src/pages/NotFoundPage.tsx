import { Link } from "react-router-dom";
import { StatusLayout } from "@/components/layout/StatusLayout";
import { SEO } from "@/components/SEO";
import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <>
      <SEO title="Page not found" description="This page does not exist on Telemetry." noindex />
      <StatusLayout
        label="404"
        title="Page not found"
        description="The address may be mistyped, or the page may have moved."
      >
        <Button asChild className="h-11 px-5">
          <Link to="/">Go to homepage</Link>
        </Button>
      </StatusLayout>
    </>
  );
}
