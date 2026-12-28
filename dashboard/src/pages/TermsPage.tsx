import { Link } from "react-router-dom";
import { ContactEmail, LegalLayout, LegalSection } from "@/components/layout/LegalLayout";
import { OPERATOR } from "@/lib/legal";

export default function TermsPage() {
  return (
    <LegalLayout
      title="Terms of Service"
      description="The rules for using the hosted Telemetry service."
      path="/terms"
      updated="2026-12-28"
    >
      <LegalSection title="Agreement">
        <p>
          These terms cover the hosted Telemetry service run by {OPERATOR.name}, {OPERATOR.location}. By
          signing in or using the service, you agree to them. If you use Telemetry for an organization,
          you confirm that you can accept these terms on its behalf.
        </p>
        <p>
          The <Link to="/privacy">Privacy Policy</Link> explains what data Telemetry collects and how it
          is handled.
        </p>
      </LegalSection>

      <LegalSection title="The service">
        <p>
          The hosted service is free. It is provided as is and as available, without any warranty. I do
          not promise that it will always be online, error free, or that its numbers will be complete.
        </p>
        <p>
          I may change, limit, or stop the service at any time. If I plan to shut it down, I will try to
          give notice so you can export your data.
        </p>
      </LegalSection>

      <LegalSection title="Your account">
        <p>
          You sign in with GitHub and are responsible for what happens under your account. Keep your
          share links private, since anyone who has one can view the statistics it shows.
        </p>
      </LegalSection>

      <LegalSection title="Your visitors">
        <p>
          You control the visitor data your site collects, and Telemetry processes it for you. As the
          site owner, you must:
        </p>
        <ul>
          <li>Tell your visitors that your site uses analytics and what it collects.</li>
          <li>Get any consent your law requires before tracking them.</li>
          <li>Answer your visitors' requests about their data.</li>
        </ul>
      </LegalSection>

      <LegalSection title="No personal data in events">
        <p>
          Do not send personal data in goals, goal properties, page paths, or UTM values. That includes
          names, email addresses, phone numbers, and account IDs. Telemetry stores these fields as it
          receives them.
        </p>
      </LegalSection>

      <LegalSection title="Acceptable use">
        <p>When you use Telemetry, you must not:</p>
        <ul>
          <li>Track a site you do not own or have permission to track.</li>
          <li>Try to identify individual visitors from the data.</li>
          <li>Break the law or help someone else break it.</li>
          <li>Overload the service, get around its limits, or send fake events.</li>
          <li>Try to access another person's account or data.</li>
          <li>Interfere with the service's security or operation.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Ending use">
        <p>
          You can stop at any time by deleting your sites and asking me to delete your account. I may
          suspend or remove an account or site that breaks these terms or puts the service at risk.
        </p>
      </LegalSection>

      <LegalSection title="Open source code">
        <p>
          The Telemetry source code is available under the{" "}
          <a
            href="https://github.com/atharvdange618/Telemetry/blob/main/LICENSE"
            target="_blank"
            rel="noopener noreferrer"
          >
            MIT License
          </a>
          . That license governs your use of the code, including running your own copy. These terms
          govern the hosted service.
        </p>
      </LegalSection>

      <LegalSection title="Limitation of liability">
        <p>
          To the extent the law allows, I am not liable for any loss arising from your use of the
          service, including lost data, lost profits, or downtime.
        </p>
      </LegalSection>

      <LegalSection title="Governing law">
        <p>
          These terms are governed by the laws of India. The courts in Pune, Maharashtra have exclusive
          jurisdiction over any dispute arising from them.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>
          When these terms change, I will update this page and the date at the top. If you keep using the
          service after a change, you accept the new terms.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Questions about these terms can go to <ContactEmail />.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
