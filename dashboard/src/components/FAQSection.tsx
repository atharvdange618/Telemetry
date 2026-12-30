import { OPERATOR } from "@/lib/legal";

const DOCS_URL = `${import.meta.env.VITE_API_URL}/docs.md`;

const faqs = [
  {
    question: "How is Telemetry different from Google Analytics?",
    answer:
      "Telemetry sets no cookies, doesn't follow visitors across sites, and never stores a raw IP address. Unlike Google Analytics, it's open source and you can host it yourself.",
  },
  {
    question: "Do I need to show cookie banners?",
    answer:
      "There's no cookie banner built in, since the script sets no cookies. But a pageview still records the hashed visitor ID and country and city, so whether your site needs consent depends on your jurisdiction and what else you collect.",
  },
  {
    question: "How accurate is cookieless tracking?",
    answer:
      "Visitors are counted by a salted hash of IP, browser, and site rather than a cookie, so a person who clears cookies or blocks storage still shows up in your numbers. Within a quarter the same browser counts once; after the salt rotates it's counted as a new visitor.",
  },
  {
    question: "Can I migrate from Google Analytics?",
    answer:
      "Yes. Historical data can't be directly imported due to different data models, but you can start collecting data with Telemetry immediately. Many users run both systems in parallel during the transition.",
  },
  {
    question: "Is Telemetry suitable for e-commerce?",
    answer:
      "Telemetry tracks page views, conversions, and user flows effectively. You can track product page views, checkout funnel performance, and conversion rates while maintaining customer privacy.",
  },
  {
    question: "How do I install it?",
    answer: (
      <>
        Add one script tag to your site. It's about 3KB gzipped and sends events
        in the background without cookies, so it won't block page loads. The{" "}
        <a
          href={DOCS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline underline-offset-2 hover:decoration-2"
        >
          integration guide
        </a>{" "}
        covers the snippet, single-page apps, goals, and the API.
      </>
    ),
  },
  {
    question: "What about bot traffic?",
    answer:
      "Telemetry includes built-in bot detection and filtering. We automatically filter out known bots, crawlers, and suspicious traffic patterns.",
  },
  {
    question: "Can I export my data?",
    answer:
      "Yes. Since you own your data, you can export it anytime in CSV and JSON. If you're self-hosting, you have direct database access.",
  },
];

export function FAQSection() {
  return (
    <section id="faq" className="py-24 px-6 lg:px-8 border-t border-border/50">
      <div className="max-w-5xl mx-auto">
        <h2 className="font-heading text-3xl md:text-4xl text-foreground mb-4 text-balance text-center">
          Frequently Asked Questions
        </h2>
        <p className="text-muted-foreground text-lg mb-12 text-center">
          How it compares to Google Analytics, what it counts, and how to install it
        </p>

        <div className="grid md:grid-cols-2 gap-x-12 gap-y-8">
          {faqs.map((faq) => (
            <div key={faq.question}>
              <h3 className="font-heading text-base text-foreground mb-1.5">
                {faq.question}
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {faq.answer}
              </p>
            </div>
          ))}
        </div>

        <p className="text-center text-sm text-muted-foreground mt-12">
          Still have questions?{" "}
          <a
            href={`mailto:${OPERATOR.email}`}
            className="text-primary underline underline-offset-2 hover:decoration-2"
          >
            Contact us
          </a>
        </p>
      </div>
    </section>
  );
}
