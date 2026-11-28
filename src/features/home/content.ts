// Static content the web dashboard shows that no API serves yet (API_CONTRACT G-15).
// Keep in step with the web's dashboard until a Project Master / platforms API exists (Wave 2).

export const HEADLINE = {
  title: "Empowering Communities through Livestock Entrepreneurship",
  tagline: "Healthy Animals | Empowered Communities",
};

export const FEATURED_PROJECTS = [
  { name: "Project AJAH", summary: "From a goat to a growing enterprise.", colors: ["#1B5E3B", "#C9A646"] },
  { name: "Sujalam Suphalam", summary: "Livestock-linked livelihoods.", colors: ["#3F7D4E", "#9BC27A"] },
] as const;

/** Business platforms keep their Coming soon tag and do nothing on tap until they exist (B-04). */
export const PLATFORMS = [
  { name: "CRM", summary: "Farmers, customers and partners" },
  { name: "Digital Marketplace", summary: "Goats, meat and farm inputs" },
  { name: "FPO Collaboration", summary: "Farmer Producer Organisations" },
  { name: "Goatpreneur Hub Partners", summary: "Women-led enterprises" },
] as const;

/** Department slugs that have their own workspace module (B-05 "Workspace" tag, B-06 Open workspace). */
export const WORKSPACE_SLUGS: Record<string, { module: string; label: string; opens: string }> = {
  "hr-administration": { module: "hr", label: "HR & Administration", opens: "Opens the M-DESK HR workspace" },
  "finance-accounts": { module: "finance", label: "Finance & Accounts", opens: "Finance workspace" },
  "technology-mis": { module: "tech", label: "Technology & MIS", opens: "Opens in the in-app browser" },
  "animal-health-veterinary-services": { module: "animal-health", label: "Animal Health & Veterinary", opens: "Opens in the in-app browser" },
};
export const MODULE_SLUG: Record<string, string> = Object.fromEntries(Object.entries(WORKSPACE_SLUGS).map(([slug, w]) => [w.module, slug]));
