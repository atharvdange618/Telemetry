import { Check, X } from "lucide-react";
import { useId } from "react";

const features = [
  { name: "No cookies", telemetry: true, analytics: false },
  { name: "Open source", telemetry: true, analytics: false },
  { name: "Self-hostable", telemetry: true, analytics: false },
  { name: "Script around 3KB gzipped", telemetry: true, analytics: false },
  { name: "No raw-event retention limit", telemetry: true, analytics: false },
  { name: "Raw IPs never stored", telemetry: true, analytics: true },
  { name: "Known bots filtered", telemetry: true, analytics: true },
  { name: "Goals and funnels", telemetry: true, analytics: true },
  { name: "Free", telemetry: true, analytics: true },
];

export function ComparisonSection() {
  const titleId = useId();

  return (
    <section className="py-24 px-6 lg:px-8 border-t border-border/50">
      <div className="max-w-3xl mx-auto">
        <h2 id={titleId} className="font-heading text-3xl md:text-4xl text-foreground mb-4 text-balance text-center">
          Telemetry vs. Google Analytics
        </h2>
        <p className="text-muted-foreground text-lg mb-12 text-center max-w-xl mx-auto">
          Where the two differ, and where they don&rsquo;t.
        </p>

        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <table aria-labelledby={titleId} className="w-full table-fixed text-sm">
            <thead>
              <tr className="text-muted-foreground border-b border-border">
                <th scope="col" className="px-3 py-4 text-left font-medium sm:px-6">Feature</th>
                <th scope="col" className="px-3 py-4 text-center font-medium text-primary sm:px-6">Telemetry</th>
                <th scope="col" className="px-3 py-4 text-center font-medium sm:px-6">Google Analytics</th>
              </tr>
            </thead>
            <tbody>
              {features.map((feature) => (
                <tr key={feature.name} className="border-b border-border/50 last:border-0">
                  <th scope="row" className="px-3 py-3.5 text-left font-normal text-foreground sm:px-6">{feature.name}</th>
                  {[feature.telemetry, feature.analytics].map((included, column) => (
                    <td key={column} className="px-3 py-3.5 text-center sm:px-6">
                      {included ? (
                        <Check aria-hidden="true" className="mx-auto w-4 h-4 text-success-text" />
                      ) : (
                        <X aria-hidden="true" className="mx-auto w-4 h-4 text-destructive" />
                      )}
                      <span className="sr-only">{included ? "Yes" : "No"}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
