export const PLATFORMS = ["Windows", "macOS", "Linux", "FreeBSD", "Android", "iOS", "Web", "Other"] as const;
export const EDITORIAL_KINDS = ["journal", "research", "columns"] as const;
export type EditorialKind = (typeof EDITORIAL_KINDS)[number];
export type Release = { platform: string; version: string; url: string; architecture: string; requirements: string; checksum: string; notes: string; date: string; displayName?: string; forDistros?: string };
export type Product = { communityCreator?: string; id: string; slug: string; name: string; tagline: string; description: string; category: "software" | "app" | "cli"; platforms: string[]; status: "concept" | "development" | "released"; featured: boolean; accent: "peach" | "lavender" | "mint"; visual: "notes" | "mobile" | "terminal"; features: string[]; screenshots: string[]; video?: string; repository: string; license: string; releases: Release[]; seoTitle?: string; seoDescription?: string; keyword?: string; faq?: string; privacyPolicy?: string; termsOfUse?: string; supportText?: string; legalUpdatedAt?: string; howToSteps?: string[]; updatedAt?: number; published: boolean };
export type Article = { id: string; slug: string; title: string; summary: string; body: string; tag: string; author: string; date: string; publishedAt?: string; cover: string; coverAlt?: string; coverCredit?: string; seoTitle?: string; seoDescription?: string; video?: string; references?: {label:string;url:string}[]; draftOwner?: string; idempotencyKey?: string; updatedAt?: number; published: boolean };
export type TeamMember = { id: string; name: string; role: string; bio: string; initials: string; image: string; url: string; published: boolean };
export type Settings = { name: string; email: string; tagline: string; heroLine1: string; heroLine2: string; heroDescription: string; mission: string; about: string; introVideo?: string; donationIntro: string; donationUrl: string; donationMonthlyUrl: string; donationProvider: string; donationTransparency: string; githubUrl: string; youtubeUrl?: string; xUrl?: string; linkedinUrl?: string; instagramUrl?: string; discordUrl?: string; facebookUrl?: string; tiktokUrl?: string; whatsappUrl?: string; footerNote: string; hiring: boolean; auriGuides: Record<string,string> };
export type SiteContent = { settings: Settings; products: Product[]; journal: Article[]; research: Article[]; columns: Article[]; team: TeamMember[] };
export type ContentKind = "products" | "journal" | "research" | "columns" | "team" | "settings";

export const defaultContent: SiteContent = {
  settings: {
    name: "Aur Labs", email: "aur@aurlabs.online", tagline: "Good software. For everyone.",
    heroLine1: "Good software.", heroLine2: "For everyone.",
    heroDescription: "Useful tools. Thoughtful design. Zero price tags. We’re an independent, non-profit team building software that puts people first.",
    mission: "We believe great software should open doors. Not put a price on them.",
    about: "Aur Labs is an independent, non-profit software initiative building free software and apps for people everywhere. We bring thoughtful design and practical engineering to everyday challenges, so more people can benefit from technology.\n\nHave a problem worth solving? Tell us about it. We’ll listen, explore what’s possible, and do our best to build a useful solution. We can’t promise to solve every challenge, but we can promise to take yours seriously.",
    donationIntro: "Free for the people who use it. Powered by the people who believe in it. Your support can help cover hosting, development tools, accessibility testing, and the time it takes to build something useful.",
    donationUrl: "", donationMonthlyUrl: "", donationProvider: "Support Aur Labs",
    donationTransparency: "We are setting up our donation channels. Until then, contact us to discuss a contribution. We’ll confirm the payment method and purpose with you before you send anything. No funds are collected on this website. We do not currently claim that contributions are tax-deductible.",
    introVideo: "", githubUrl: "https://github.com/B-max12/aurlabs-complete-site", youtubeUrl: "https://www.youtube.com/@aurlabs", xUrl: "", linkedinUrl: "", instagramUrl: "https://www.instagram.com/aur_labs/", discordUrl: "", facebookUrl: "https://www.facebook.com/people/Aur-Labs/61596970122791/", tiktokUrl: "https://www.tiktok.com/@open.dot1", whatsappUrl: "https://whatsapp.com/channel/0029Vb9SqTH5Ui2cFCzFxU3y", footerNote: "Built with care. Made for everyone.", hiring: true, auriGuides: {},
  },
  products: [
    {id:"aur-notes",slug:"aur-notes",name:"Aur Notes",tagline:"A little room for your next big idea.",description:"A concept for a calm desktop workspace that makes everyday notes feel simple. This illustrative product gives you a preview of the kind of thoughtful, approachable tools we want to build.\n\nThis is a design concept, not a released application. Features and target platforms describe the proposed direction and are not confirmed capabilities.",category:"software",platforms:["Windows","macOS","Linux"],status:"concept",featured:true,accent:"lavender",visual:"notes",features:["A calm, focused writing space","Simple notebooks and quick search","A free tool for everyday ideas"],screenshots:[],repository:"",license:"To be confirmed before release",releases:[],published:true},
    {id:"aur-pocket",slug:"aur-pocket",name:"Aur Pocket",tagline:"Your everyday, a little more together.",description:"An illustrative mobile app concept for keeping small tasks and useful ideas close. A thoughtful interface, a little clarity, and fewer distractions.\n\nThis is a design concept. There is no Android or iOS download yet. The proposed interface and platform targets are examples for the future catalogue.",category:"app",platforms:["Android","iOS"],status:"concept",featured:true,accent:"peach",visual:"mobile",features:["A clear view of the day","Gentle, useful reminders","Designed with one-handed use in mind"],screenshots:[],repository:"",license:"To be confirmed before release",releases:[],published:true},
    {id:"aur-cli",slug:"aur-cli",name:"Aur CLI",tagline:"Less busywork. More building.",description:"A concept for a friendly command-line companion, designed to make repeatable developer tasks easier to understand.\n\nThis is a catalogue concept, not a working command-line package. Commands shown in the interface are illustrative and should not be installed or run.",category:"cli",platforms:["Windows","macOS","Linux"],status:"concept",featured:true,accent:"mint",visual:"terminal",features:["Readable, helpful terminal output","Guided setup without the guesswork","A simpler development routine"],screenshots:[],repository:"",license:"To be confirmed before release",releases:[],published:true}
  ],
  journal: [
    {id:"why-free",slug:"why-we-build-for-everyone",title:"Good tools shouldn’t be a privilege.",summary:"The idea behind Aur Labs, and why access belongs at the heart of what we build.",tag:"From the lab",author:"Aur Labs",date:"2026-10-11",cover:"",published:true,body:"A useful tool can change a day. It can save someone an hour, make a complicated task understandable, or help an idea become something real. Access to those tools matters.\n\n## Why access comes first\n\nAur Labs exists to build free software and apps for people everywhere. Our starting point is simple: listen to a real problem, understand who experiences it, and look for the smallest helpful solution.\n\n## Free does not mean careless\n\nFree doesn’t mean careless. We want our work to feel considered, welcoming, and easy to use. That includes clear interfaces, honest product information, and support that treats people with respect.\n\nWe’re at the beginning. The catalogue currently includes clearly marked design concepts, and we’ll share verified releases as they become available. If you have a problem, a skill, or an idea to contribute, there’s a place to start here."},
    {id:"design-with-care",slug:"designing-with-a-little-more-care",title:"A little less friction. A little more care.",summary:"Our approach to interfaces that help people feel capable, one small decision at a time.",tag:"Design notes",author:"Aur Labs",date:"2026-10-11",cover:"",published:true,body:"A good interface answers the next question before it becomes a problem. What does this button do? Where did my work go? How can I fix this mistake?\n\n## Making controls and recovery clear\n\nWe aim to make those answers visible. Clear labels, helpful examples, readable type, and forgiving forms are part of that commitment.\n\n## Quiet guidance over clutter\n\nOur website companion Auri is a small expression of this idea. It offers guidance when you ask and explains form errors with an example. It doesn’t need to interrupt you to be useful.\n\nThese are design principles we intend to keep improving through feedback. Tell us where something feels confusing, and help us make it clearer."}
  ],
  research: [
    {id:"accessibility",slug:"making-useful-tools-more-accessible",title:"What makes a free tool truly accessible?",summary:"An open question about devices, connectivity, language, and the people software leaves out.",tag:"Research direction",author:"Aur Labs",date:"2026-10-11",cover:"",published:true,body:"Price is one barrier to access, but it isn’t the only one. A tool may be free and still be difficult to use on an older device, a slow connection, or with assistive technology.\n\n## Beyond zero price tags\n\nWe want to explore how simple interfaces, small downloads, clear language, and thoughtful platform support can make software more useful to more people.\n\n## What this research direction covers\n\nThis is a research direction, not a completed study. No findings, benchmarks, or participant results are claimed here.\n\nHave a relevant experience or an idea for an experiment? Share it through our contact page. Practical examples can help shape the questions we investigate next."}
  ],
  columns: [],
  team: [
    {id:"awab",name:"Awab Ur Rehman",role:"Founder & CEO",bio:"Leading Aur Labs with a simple mission: make useful technology available to more people.",initials:"AR",image:"",url:"",published:true},
    {id:"nafisa",name:"Nafisa",role:"UI/UX Designer",bio:"Shaping thoughtful, approachable experiences that help people feel at home with technology.",initials:"N",image:"",url:"",published:true}
  ]
};

export const categoryLabel = (c: string) => c === "software" ? "Desktop software" : c === "app" ? "Mobile app" : "Command line";
export const statusLabel = (s: string) => s === "released" ? "Available now" : s === "development" ? "In development" : "Concept preview";
export function cleanRepoUrl(url?: string): string {
  const trimmed = (url || "").trim();
  if (!trimmed) return "";
  return trimmed.replace(/\.git(?:\/)?$/i, "");
}
const STRIP_TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "fbclid",
  "gclid",
]);

/** Removes tracking query parameters from same-origin aurlabs.online links. */
export function sanitizeSameOriginUrl(rawUrl: string): string {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "";
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    if (host === "aurlabs.online" || host === "www.aurlabs.online") {
      u.protocol = "https:";
      u.hostname = "aurlabs.online";
      for (const key of [...u.searchParams.keys()]) {
        if (STRIP_TRACKING_PARAMS.has(key.toLowerCase())) {
          u.searchParams.delete(key);
        }
      }
      return u.toString();
    }
  } catch {
    // leave non-absolute URLs untouched
  }
  return trimmed;
}

export function cleanDisplayText(s?: string): string {
  if (!s) return "";
  return s
    .replace(/\*{1,3}([^*\n]+)\*{1,3}/g, "$1")
    .replace(/_{1,3}([^_\n]+)_{1,3}/g, "$1")
    .replace(/^\s*[-*_]{3,}\s*$/gm, "")
    .replace(/^\s*[-*_]\s+/gm, "")
    .replace(/\s+[-—–_]+\s+/g, " ")
    .replace(/[*_]+/g, "")
    .replace(/(^|\s)-+(\s|$)/g, "$1$2");
}
