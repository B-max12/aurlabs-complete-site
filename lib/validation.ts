import { z } from "zod";
import { discoveryRepo } from "./discovery";
import { EDITORIAL_KINDS, PLATFORMS, sanitizeSameOriginUrl } from "./content";
import { validateSocialUrl, type SocialKey } from "./social";
const short = z.string().trim().min(1).max(160);
const text = z.string().trim().max(30000);
export const safeURL = z.string().trim().max(2000).refine(v => {if(!v)return true;try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}}, "Use a complete HTTPS URL.");
export function socialURL(key: SocialKey) {
  return z.string().trim().max(2000).default("").superRefine((v, ctx) => {
    const res = validateSocialUrl(key, v);
    if (!res.ok) {
      ctx.addIssue({ code: "custom", message: res.error });
    }
  });
}
const imageURL = z.string().trim().max(2000).refine(v=>!v||/^\/api\/media\/[a-f0-9-]+\.(png|jpg|webp|gif)$/.test(v)||safeURL.safeParse(v).success,"Use an uploaded image or HTTPS image URL.");
export const videoURL = z.string().trim().max(2000).refine(v=>!v||/^\/api\/media\/[a-f0-9-]+\.(mp4|webm)$/.test(v)||safeURL.safeParse(v).success,"Use an uploaded MP4/WebM video or HTTPS video URL.");
const slug=z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);
const PROTECTED_PRODUCT_SLUGS = new Set(["products","discovery","about","journal","research","columns","join","support","contact","privacy","terms","admin","api"]);
const base={id:z.string().regex(/^[a-z0-9-]{1,100}$/),published:z.boolean()};
export const editorialKindSchema = z.enum(EDITORIAL_KINDS);
export const releaseSchema=z.object({platform:z.enum(PLATFORMS),version:short,url:safeURL.refine(v=>!!v,"Add a release download URL."),architecture:short,requirements:text,checksum:z.string().trim().max(128).refine(v=>!v||/^[a-fA-F0-9]{64}$/.test(v),"SHA-256 must contain 64 hexadecimal characters."),notes:text,date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),displayName:z.string().trim().max(80).default(""),forDistros:z.string().trim().max(120).default("")});
export const productSchema=z.object({...base,slug,communityCreator:z.string().trim().max(100).default(""),name:short,tagline:short,description:text.refine(v=>v.length>10),category:z.enum(["software","app","cli"]),platforms:z.array(z.enum(PLATFORMS)).min(1),status:z.enum(["concept","development","released"]),featured:z.boolean(),accent:z.enum(["peach","lavender","mint"]),visual:z.enum(["notes","mobile","terminal"]),features:z.array(short).max(12),screenshots:z.array(imageURL).max(12),video:videoURL.default(""),repository:safeURL,license:short,releases:z.array(releaseSchema).max(60),seoTitle:z.string().trim().max(70).default(""),seoDescription:z.string().trim().max(170).default(""),keyword:z.string().trim().max(80).default(""),faq:z.string().max(4000).default(""),privacyPolicy:text.default(""),termsOfUse:text.default(""),supportText:text.default(""),legalUpdatedAt:z.string().trim().max(20).refine(v=>!v||/^\d{4}-\d{2}-\d{2}$/.test(v),"Use YYYY-MM-DD date format.").default(""),howToSteps:z.array(z.string().trim().min(1).max(300)).max(20).default([])}).superRefine((v,c)=>{if(PROTECTED_PRODUCT_SLUGS.has(v.slug))c.addIssue({code:"custom",path:["slug"],message:"This URL slug is reserved and cannot be used for a product."});if(v.communityCreator){if(!discoveryRepo(v.repository))c.addIssue({code:"custom",path:["repository"],message:"Add the original project’s GitHub repository URL (https://github.com/owner/repo)."});if(!v.license||/^(?:unknown|proprietary|to be confirmed)/i.test(v.license))c.addIssue({code:"custom",path:["license"],message:"Identify the project's open-source license."});if(v.published&&v.status!=="released")c.addIssue({code:"custom",path:["status"],message:"Publish Discovery listings only when a release is available."});}if(v.status==="released"&&!v.releases.length)c.addIssue({code:"custom",path:["releases"],message:"A released product needs at least one real download."});for(const r of v.releases)if(!v.platforms.includes(r.platform))c.addIssue({code:"custom",path:["releases"],message:"Release platforms must also be selected as product platforms."});});
const referenceItemSchema = z.object({
  label: short,
  url: safeURL.refine((v) => !!v, "Add a reference URL.").transform((v) => sanitizeSameOriginUrl(v)),
});
const referenceListSchema = z.array(referenceItemSchema).max(20).default([]);
const isoUtcOptional = z.string().trim().max(40).refine(v=>!v||/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(v),"Use ISO-8601 UTC timestamp.").optional();
export const articleSchema=z.object({...base,slug,title:short,summary:z.string().trim().min(10).max(500),body:text.refine(v=>v.length>20),tag:short,author:short,date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),publishedAt:isoUtcOptional,cover:imageURL,coverAlt:z.string().trim().max(240).default(""),coverCredit:z.string().trim().max(200).default(""),seoTitle:z.string().trim().max(70).default(""),seoDescription:z.string().trim().max(170).default(""),video:videoURL.default(""),references:referenceListSchema});
export const editorialDraftCreateSchema=z.object({
  id:z.string().regex(/^[a-z0-9-]{1,100}$/).optional(),
  kind:editorialKindSchema,
  slug,
  title:short,
  summary:z.string().trim().min(10).max(500),
  body:text.refine(v=>v.length>20),
  tag:short.optional(),
  author:short.default("Aur Labs"),
  date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  cover:imageURL.default(""),
  coverAlt:z.string().trim().max(240).default(""),
  coverCredit:z.string().trim().max(200).default(""),
  seoTitle:z.string().trim().max(70).default(""),
  seoDescription:z.string().trim().max(170).default(""),
  video:videoURL.default(""),
  references:referenceListSchema,
  idempotencyKey:z.string().trim().regex(/^[a-zA-Z0-9:._-]{4,120}$/).optional(),
});
export const editorialDraftUpdateSchema=z.object({
  slug:slug.optional(),
  title:short.optional(),
  summary:z.string().trim().min(10).max(500).optional(),
  body:text.refine(v=>v.length>20).optional(),
  tag:short.optional(),
  author:short.optional(),
  date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  cover:imageURL.optional(),
  coverAlt:z.string().trim().max(240).optional(),
  coverCredit:z.string().trim().max(200).optional(),
  seoTitle:z.string().trim().max(70).optional(),
  seoDescription:z.string().trim().max(170).optional(),
  video:videoURL.optional(),
  references:z.array(referenceItemSchema).max(20).optional(),
});
export const teamSchema=z.object({...base,name:short,role:short,bio:z.string().trim().max(1000),initials:z.string().min(1).max(4),image:imageURL,url:safeURL});
export const settingsSchema=z.object({name:short,email:z.string().email().max(254),tagline:short,heroLine1:short,heroLine2:short,heroDescription:z.string().min(10).max(600),mission:z.string().min(10).max(500),about:text,introVideo:videoURL.default(""),donationIntro:text,donationUrl:safeURL,donationMonthlyUrl:safeURL,donationProvider:short,donationTransparency:text,githubUrl:socialURL("githubUrl"),youtubeUrl:socialURL("youtubeUrl"),xUrl:socialURL("xUrl"),linkedinUrl:socialURL("linkedinUrl"),instagramUrl:socialURL("instagramUrl"),discordUrl:socialURL("discordUrl"),facebookUrl:socialURL("facebookUrl"),tiktokUrl:socialURL("tiktokUrl"),whatsappUrl:socialURL("whatsappUrl"),footerNote:short,hiring:z.boolean(),auriGuides:z.record(z.string().regex(/^[a-z-]{1,40}$/),z.string().trim().max(350)).default({}).refine(v=>Object.keys(v).length<=40,"Use at most 40 guidance rules.")});
const profile={name:z.string().trim().min(2,"Please enter your name.").max(120),email:z.string().trim().email("Use an email such as you@example.com.").max(254),website:z.string().max(0),consent:z.literal(true)};
export const joinSchema=z.object({...profile,kind:z.literal("join"),role:z.enum(["Frontend development","Backend development","Mobile development","UI/UX design","DevOps & infrastructure","Quality & accessibility","Research & writing","Community & support"]),stack:z.string().trim().min(2).max(500),experience:z.enum(["Learning / first contribution","Less than 1 year","1–3 years","3+ years"]),portfolio:safeURL,timezone:z.string().trim().min(2).max(100),hours:z.enum(["1–3 hours","4–7 hours","8–15 hours","16+ hours"]),availability:z.string().trim().min(3).max(500),motivation:z.string().trim().min(30,"Tell us a little more—at least 30 characters.").max(3000),problem:z.string().trim().min(30).max(3000),collaboration:z.string().trim().min(20).max(2000),volunteer:z.literal(true),idempotencyKey:z.string().uuid()});
export const contactSchema=z.object({...profile,kind:z.literal("contact"),topic:z.enum(["A problem to solve","Product support","Partnership","Donation question","Something else"]),subject:z.string().trim().min(4).max(160),product:z.string().max(160),platform:z.string().max(100),message:z.string().trim().min(30,"Please give us at least 30 characters of context.").max(5000),idempotencyKey:z.string().uuid()});
export const notifySchema=z.object({kind:z.literal("notify"),email:z.string().trim().email("Use an email such as you@example.com.").max(254),product:z.string().trim().min(1,"Choose a product.").max(160),platform:z.string().trim().max(100).default(""),website:z.string().max(0),idempotencyKey:z.string().uuid()});
export const submissionSchema=z.discriminatedUnion("kind",[joinSchema,contactSchema,notifySchema]);
