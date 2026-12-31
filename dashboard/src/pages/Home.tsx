import { ComparisonSection } from "@/components/ComparisonRow";
import { FAQSection } from "@/components/FAQSection";
import { FeaturesBento } from "@/components/FeaturesBento";
import { FinalCtaSection } from "@/components/FinalCtaSection";
import { Footer } from "@/components/Footer";
import { HeroSection } from "@/components/HeroSection";
import { HowItWorksSection } from "@/components/HowItWorksSection";
import { Navigation } from "@/components/Navigation";
import { SEO } from "@/components/SEO";

export default function Home() {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:bg-primary focus:text-primary-foreground focus:px-4 focus:py-2 focus:rounded-lg focus:text-sm"
      >
        Skip to content
      </a>
      <SEO
        title="Privacy-First Open-Source Web Analytics"
        description="Telemetry is a cookieless, privacy-focused open-source analytics platform. See which pages people read and where they came from, without cookies or cross-site tracking."
        keywords="analytics, web analytics, privacy-first, cookieless, open source, self-hosted, telemetry, visitor tracking"
        canonicalPath="/"
      />
      <Navigation />
      <main id="main-content" tabIndex={-1} className="min-h-screen">
        <HeroSection />
        <FeaturesBento />
        <HowItWorksSection />
        <ComparisonSection />
        <FAQSection />
        <FinalCtaSection />
      </main>
      <Footer />
    </>
  );
}
