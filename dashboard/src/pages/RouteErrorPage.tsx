import { isRouteErrorResponse, Link, useRouteError } from "react-router-dom";
import { StatusLayout } from "@/components/layout/StatusLayout";
import { SEO } from "@/components/SEO";
import { Button } from "@/components/ui/button";
import NotFoundPage from "./NotFoundPage";

export default function RouteErrorPage() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;

  return (
    <>
      <SEO title="Something went wrong" description="This page failed to load." noindex />
      <StatusLayout
        title="Something went wrong"
        description="This page failed to load. Reload it to try again."
      >
        <Button className="h-11 px-5" onClick={() => window.location.reload()}>
          Reload page
        </Button>
        <Button asChild variant="outline" className="h-11 px-5">
          <Link to="/">Go to homepage</Link>
        </Button>
      </StatusLayout>
    </>
  );
}
