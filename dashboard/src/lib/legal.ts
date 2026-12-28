export const OPERATOR = {
  name: "Atharv Dange",
  location: "Pune, India",
  email: "atharvdange618@gmail.com",
} as const;

export interface DataItem {
  label: string;
  detail: string;
  // Prisma schema fields this item covers. A test checks them against the schema.
  fields: readonly string[];
}

export const ACCOUNT_DATA: readonly DataItem[] = [
  { label: "Email address", detail: "Your verified primary GitHub email.", fields: ["User.email"] },
  { label: "Name", detail: "Your GitHub name, or your username if no name is set.", fields: ["User.name"] },
  { label: "Avatar", detail: "The link to your GitHub profile picture.", fields: ["User.image"] },
  { label: "GitHub account ID", detail: "Links your account to GitHub.", fields: ["Account.providerAccountId"] },
  { label: "Sites", detail: "Each site's name, allowed domains, and tracking key.", fields: ["Tenant.name", "Tenant.domains", "Tenant.apiKey"] },
  { label: "Share links", detail: "The label, period, and filters of each share link you create.", fields: ["ShareLink.label", "ShareLink.config"] },
];

export const VISITOR_DATA: readonly DataItem[] = [
  { label: "Hashed visitor ID", detail: "A one-way hash used to count visitors.", fields: ["Event.visitorId"] },
  { label: "Session ID", detail: "A random ID that groups events from one browser tab.", fields: ["Event.sessionId"] },
  { label: "Page", detail: "The hostname and path of the page, without its query string.", fields: ["Event.hostname", "Event.path"] },
  { label: "Referrer", detail: "The full referrer URL the browser reports.", fields: ["Event.referrer"] },
  {
    label: "UTM values",
    detail: "Campaign source, medium, name, term, and content from the page URL.",
    fields: ["Event.utmSource", "Event.utmMedium", "Event.utmCampaign", "Event.utmTerm", "Event.utmContent"],
  },
  {
    label: "Browser and operating system",
    detail: "Name and version of each.",
    fields: ["Event.browser", "Event.browserVersion", "Event.os", "Event.osVersion"],
  },
  { label: "Language", detail: "The browser's preferred language.", fields: ["Event.language"] },
  {
    label: "Screen size and device",
    detail: "Screen width and height. Device type (mobile, tablet, or desktop) is worked out from the width.",
    fields: ["Event.screenWidth", "Event.screenHeight"],
  },
  { label: "Location", detail: "Approximate country and city.", fields: ["Event.country", "Event.city"] },
  { label: "Scroll depth", detail: "How far down a page the visitor scrolled.", fields: ["Event.scrollDepth"] },
  { label: "Outbound links", detail: "The full URL and domain of links clicked to other sites.", fields: ["Event.outboundUrl", "Event.outboundDomain"] },
  {
    label: "Web Vitals",
    detail: "Page speed and responsiveness timings.",
    fields: ["Event.lcp", "Event.inp", "Event.fid", "Event.cls", "Event.ttfb", "Event.fcp"],
  },
  { label: "Goals", detail: "Goal names and any properties the site owner attaches.", fields: ["Event.goalName", "Event.properties"] },
  { label: "Event type and time", detail: "What kind of event it was and when it arrived.", fields: ["Event.type", "Event.createdAt"] },
];
