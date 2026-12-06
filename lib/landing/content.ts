/**
 * Landing page content: header, hero and footer.
 * Anything marked `PLACEHOLDER` must be confirmed before launch.
 */

export const DOCS_URL = "/developers"
export const HELP_URL = "/help"

export const navLinks = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Templates", href: "/templates" },
  { label: "Pricing", href: "/pricing" },
  { label: "Developers", href: DOCS_URL },
  // Where signed-in users create and manage invoices. Route not built yet.
] as const

export const REPO_URL = "https://github.com/Hilal-11/prettyBills.pro"
const repoFile = (file: string) => `${REPO_URL}/blob/main/${file}`

export type FooterLink = { label: string; href: string; badge?: string }

/**
 * Footer columns: what PrettyBills does, then where to get help and how to
 * take part. Only pages that exist are linked.
 * TODO before launch: add /privacy and /terms pages (Razorpay needs them), then list them here.
 */
export const footerColumns: { title: string; links: FooterLink[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Create an invoice", href: "/create" },
      { label: "Templates", href: "/templates" },
      { label: "Quotes & proforma", href: "/quotes" },
      { label: "Credit notes", href: "/credit-notes" },
      { label: "Dashboard", href: "/dashboard" },
      { label: "Pricing", href: "/pricing" },
    ],
  },
  {
    title: "Get paid",
    links: [
      { label: "Payments", href: "/payments" },
      { label: "Receipts", href: "/receipts" },
      { label: "Balances", href: "/balances", badge: "New" },
      { label: "Transactions", href: "/transactions", badge: "New" },
      { label: "Notifications", href: "/notifications", badge: "New" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Help center", href: HELP_URL },
      { label: "Developers", href: DOCS_URL },
      { label: "Roadmap", href: `${REPO_URL}#-roadmap` },
      { label: "Report a bug", href: `${REPO_URL}/issues/new` },
    ],
  },
  {
    title: "Open source",
    links: [
      { label: "GitHub", href: REPO_URL },
      { label: "Contributing", href: repoFile("CONTRIBUTING.md") },
      { label: "Code of conduct", href: repoFile("CODE_OF_CONDUCT.md") },
      { label: "Security", href: repoFile("SECURITY.md") },
      { label: "Accessibility", href: repoFile("ACCESSIBILITY.md") },
      { label: "AGPL-3.0 license", href: repoFile("LICENSE") },
    ],
  },
]

/** Other things the same maker builds. */
export const otherProducts = [
  { name: "SnapLnk", href: "https://snaplnk.pro", blurb: "Short links, QR codes and click analytics" },
  { name: "LocalhostUI", href: "https://localhostui.com", blurb: "AI-native UI components for React" },
  { name: "SloplessUI", href: "https://slopless-ui-skills.vercel.app", blurb: "Design skills for AI coding agents" },
  { name: "hila-11.com", href: "https://hila-11.com", blurb: "Everything I build, in one place" },
] as const

export const socials = [
  { key: "instagram", label: "Instagram", href: "https://instagram.com/hilal_11_n" },
  { key: "x", label: "X", href: "https://x.com/Hilal3884871845" },
  { key: "github", label: "GitHub", href: "https://github.com/hilal-11" },
  { key: "linkedin", label: "LinkedIn", href: "https://www.linkedin.com/in/hilal-ab5466347/" },
] as const
