import { ContactEmail, LegalLayout, LegalSection } from "@/components/layout/LegalLayout";
import { ACCOUNT_DATA, OPERATOR, VISITOR_DATA } from "@/lib/legal";
import type { DataItem } from "@/lib/legal";

function DataList({ items }: { items: readonly DataItem[] }) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item.label}>
          <strong>{item.label}.</strong> {item.detail}
        </li>
      ))}
    </ul>
  );
}

export default function PrivacyPage() {
  return (
    <LegalLayout
      title="Privacy Policy"
      description="What data Telemetry collects, why, how long it is kept, and how to have it deleted."
      path="/privacy"
      updated="2026-12-28"
    >
      <LegalSection title="Who runs Telemetry">
        <p>
          Telemetry is run by {OPERATOR.name}, {OPERATOR.location}. You can reach me at <ContactEmail />.
          This policy covers the hosted service. If someone hosts Telemetry themselves, they are responsible
          for the data on their own server.
        </p>
      </LegalSection>

      <LegalSection title="Who controls the data">
        <ul>
          <li>
            <strong>Account data.</strong> I control the data about people who sign in to Telemetry.
          </li>
          <li>
            <strong>Visitor data.</strong> Each site owner controls the visitor data their site collects.
            Telemetry processes that data on the site owner's behalf.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Account data">
        <p>When you sign in with GitHub and use Telemetry, I store:</p>
        <DataList items={ACCOUNT_DATA} />
        <p>
          I use this to sign you in and run your dashboard. Your GitHub access token is used once during
          sign-in and is not stored. Under the GDPR and UK GDPR, the legal basis is providing the service
          you asked for.
        </p>
      </LegalSection>

      <LegalSection title="Visitor data">
        <p>
          When someone visits a site that uses Telemetry, the tracking script sends events that can include:
        </p>
        <DataList items={VISITOR_DATA} />
        <p>
          The script sets no cookies. It keeps the session ID in the tab's session storage until the tab
          closes. Site owners decide why they collect this data and which legal basis they rely on.
        </p>
        <p>
          A site owner can share a view of their dashboard. Anyone with that link can see the statistics
          for the period and filters the owner chose.
        </p>
      </LegalSection>

      <LegalSection title="IP addresses">
        <p>
          The server uses a visitor's IP address in memory to look up an approximate country and city in a
          local database, and to create the hashed visitor ID. The hash combines the IP address, browser
          user agent, site, and a secret salt. The salt changes every quarter, so the same visitor gets a
          new ID after each change.
        </p>
        <p>
          Telemetry never writes the raw IP address to its database or its application logs. It holds IP
          addresses briefly in memory to limit abuse. The web server in front of the API and the hosting
          providers listed below may keep standard request logs.
        </p>
      </LegalSection>

      <LegalSection title="Cookies and browser storage on this site">
        <ul>
          <li>A sign-in cookie keeps you logged in for up to 7 days.</li>
          <li>A short-lived cookie protects the GitHub sign-in step.</li>
          <li>Your theme and sidebar preferences are saved in your browser.</li>
          <li>
            When landing page analytics is enabled, Telemetry stores a random session ID in
            sessionStorage. It measures landing page visits, campaign tags, outbound clicks,
            scroll depth, and performance. The dashboard is outside this tracking scope.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Service providers">
        <ul>
          <li><strong>Vercel</strong> hosts this website and the dashboard.</li>
          <li><strong>Hostinger</strong> hosts the server and database.</li>
          <li><strong>GitHub</strong> handles sign-in and serves profile pictures.</li>
          <li>
            <strong>jsDelivr</strong> delivers the web-vitals library to visitors' browsers, so it sees
            their IP address and the site they are on.
          </li>
          <li>
            <strong>Discord</strong> receives service alerts. These contain error types and code locations,
            or a site's name, ID, and event counts when its traffic drops.
          </li>
        </ul>
        <p>I do not sell personal data.</p>
      </LegalSection>

      <LegalSection title="How long data is kept">
        <ul>
          <li>Visitor events are kept until the site owner deletes the site.</li>
          <li>Share links are kept until the owner deletes the link or the site.</li>
          <li>Account data is kept until you ask me to delete your account.</li>
        </ul>
      </LegalSection>

      <LegalSection title="International transfers">
        <p>
          I run Telemetry from India, and the providers above may process data in other countries,
          including the United States. Where the GDPR or UK GDPR applies, transfers rely on those
          providers' safeguards, such as standard contractual clauses.
        </p>
      </LegalSection>

      <LegalSection title="Your rights">
        <p>
          Under the GDPR and UK GDPR, you can ask to access, correct, delete, restrict, or move your data,
          and you can object to its use. You can also complain to your local data protection authority in
          the EU or the UK.
        </p>
        <p>
          Under India's Digital Personal Data Protection Act, 2023, you can ask for a summary of your data,
          ask me to correct or erase it, withdraw consent, nominate someone to act for you, and raise a
          complaint with me. If that does not resolve it, you can complain to the Data Protection Board of
          India.
        </p>
        <p>
          If you visited a site that uses Telemetry, contact that site's owner first. I will help them
          answer your request. Because visitor IDs are hashed and raw IP addresses are not stored, it may
          not be possible to find one visitor's events.
        </p>
      </LegalSection>

      <LegalSection title="Deleting your data">
        <p>
          You can delete a site and all of its events from the Sites page. To delete your account or make
          any other request, email <ContactEmail /> from the address on your account. I will reply within
          one month.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>When this policy changes, I will update this page and the date at the top.</p>
      </LegalSection>
    </LegalLayout>
  );
}
