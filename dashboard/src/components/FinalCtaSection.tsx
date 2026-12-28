import { Button } from "@/components/ui/button";
import { Github } from "lucide-react";
import { Link } from "react-router-dom";
import { useMe } from "@/hooks/useMe";
import { API_URL } from "@/lib/api";
import { SignInNotice } from "./SignInNotice";

export function FinalCtaSection() {
  const signedIn = Boolean(useMe().data?.user);

  return (
    <section className="py-24 px-6 lg:px-8 border-t border-border/50">
      <div className="max-w-3xl mx-auto text-center">
        <h2 className="font-heading text-3xl md:text-4xl lg:text-5xl text-foreground mb-4 text-balance">
          Add it to your site in a minute
        </h2>
        <p className="text-muted-foreground text-lg mb-10 max-w-xl mx-auto">
          Sign in with GitHub, add your site, and paste one script tag.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button
            size="lg"
            asChild
            variant="outline"
            className="cursor-pointer rounded-full h-12 px-6 text-sm font-medium border-border hover:bg-white/5 transition-all"
          >
            <a
              href="https://github.com/atharvdange618/Telemetry"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Github className="h-4 w-4 mr-2" />
              View Source
            </a>
          </Button>
          <Button
            size="lg"
            asChild
            className="cursor-pointer rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-all h-12 px-6 text-sm font-medium"
          >
            {signedIn ? (
              <Link to="/dashboard">Go to dashboard</Link>
            ) : (
              <a href={`${API_URL}/login/github`}>
                Sign in with GitHub
              </a>
            )}
          </Button>
        </div>
        {!signedIn && <SignInNotice />}
      </div>
    </section>
  );
}
