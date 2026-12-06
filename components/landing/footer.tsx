import Link from "next/link"
import { ArrowUpRightIcon } from "lucide-react"
import { FaGithub, FaInstagram, FaLinkedin, FaXTwitter } from "react-icons/fa6"
import { cn } from "cn"

import { SupportButton } from "@/components/support-button"
import { buttonVariants } from "@/components/ui/button"
import { trackAttrs } from "@/lib/analytics"
import { DOCS_URL, footerColumns, otherProducts, REPO_URL, socials, type FooterLink } from "@/lib/landing/content"

import { Logo } from "./primitives"
import { ThemeSwitch } from "./theme-toggle"

const socialIcons = { instagram: FaInstagram, x: FaXTwitter, github: FaGithub, linkedin: FaLinkedin } as const

const linkClass =
  "group/link relative inline-flex items-center gap-1 text-[13px] text-muted-foreground transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-px after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-300 hover:text-foreground hover:after:scale-x-100 focus-visible:text-foreground focus-visible:outline-none"

const headingClass = "text-[13px] font-medium text-foreground"

/**
 * Brand and open source on the left; then what PrettyBills does, help,
 * how to take part, and the maker's other products. The bottom row has
 * the copyright, the coffee button, socials and the theme switch.
 */
export function Footer() {
  return (
    <footer className="relative isolate overflow-hidden border-t">
      {/* faint perspective grid */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-56 [perspective:600px] [mask-image:linear-gradient(to_top,black,transparent)]"
      >
        <div className="absolute inset-x-[-50%] bottom-0 h-[200%] origin-bottom [transform:rotateX(60deg)] bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [background-size:40px_40px] opacity-60" />
      </div>

      <div className="mx-auto max-w-[1288px] px-4 sm:px-6">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 py-14 sm:gap-x-8 md:grid-cols-3 lg:grid-cols-[1.5fr_repeat(5,1fr)]">
          {/* brand */}
          <div className="col-span-2 md:col-span-3 lg:col-span-1">
            <Link href="/" aria-label="PrettyBills home" className="inline-block rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
              <Logo />
            </Link>
            <p className="mt-8 flex items-center gap-2 text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
              <span aria-hidden className="h-3 w-0.5 rounded-full bg-brand" />
              Open source
            </p>
            <p className="mt-2 max-w-xs text-[13px] leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">GST invoices, quotes and payments for Indian businesses.</span> Free to start, no signup needed.
            </p>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener"
              className={cn(buttonVariants({ variant: "outline" }), "mt-5 h-8 gap-1.5 px-3 text-[13px] active:scale-[0.97]")}
              {...trackAttrs("github_star_click", "footer")}
            >
              <FaGithub className="size-3.5" aria-hidden />
              Star on GitHub
            </a>
          </div>

          {footerColumns.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h2 className={headingClass}>{col.title}</h2>
              <ul className="mt-4 grid gap-2.5">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <FooterAnchor link={link} />
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <nav aria-label="More from the maker" className="col-span-2 md:col-span-1">
            <h2 className={headingClass}>More from the maker</h2>
            <ul className="mt-4 grid gap-3">
              {otherProducts.map((p) => (
                <li key={p.name}>
                  <a href={p.href} target="_blank" rel="noopener" className="group/product grid gap-0.5 focus-visible:outline-none" {...trackAttrs("other_product_click", "footer", { product: p.name })}>
                    <span className="inline-flex items-center gap-1 text-[13px] text-muted-foreground transition-colors group-hover/product:text-foreground group-focus-visible/product:text-foreground">
                      {p.name}
                      <ArrowUpRightIcon aria-hidden className="size-3 opacity-60 transition-transform duration-200 group-hover/product:translate-x-0.5 group-hover/product:-translate-y-0.5" />
                    </span>
                    <span className="text-xs leading-snug text-muted-foreground/70">{p.blurb}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="flex flex-col-reverse justify-between gap-4 border-t border-dashed py-6 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
            <p>© 2026 PrettyBills · Made with care in Kashmir, India</p>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="size-1.5 rounded-full bg-emerald-500" />
              In beta
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <SupportButton section="footer" />
            <ul className="flex items-center gap-0.5" aria-label="PrettyBills on social media">
              {socials.map((social) => {
                const Icon = socialIcons[social.key]
                return (
                  <li key={social.key}>
                    <a
                      href={social.href}
                      target="_blank"
                      rel="noopener"
                      aria-label={`PrettyBills on ${social.label}`}
                      className="grid size-8 place-items-center rounded-md text-muted-foreground transition-[color,background-color,scale] hover:bg-muted hover:text-foreground active:scale-90"
                    >
                      <Icon className="size-3.5" aria-hidden />
                    </a>
                  </li>
                )
              })}
            </ul>
            <ThemeSwitch />
          </div>
        </div>
      </div>
    </footer>
  )
}

function FooterAnchor({ link }: { link: FooterLink }) {
  const external = link.href.startsWith("http")
  const body = (
    <>
      {link.label}
      {external && <ArrowUpRightIcon aria-hidden className="size-3 opacity-60 transition-transform duration-200 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5" />}
      {link.badge && <span className="ml-1 rounded-full bg-brand/10 px-1.5 py-px text-[10px] font-medium text-brand dark:text-[#6da2ff]">{link.badge}</span>}
    </>
  )
  if (external)
    return (
      <a href={link.href} target="_blank" rel="noopener" className={linkClass}>
        {body}
      </a>
    )
  return (
    <Link href={link.href} className={linkClass} {...(link.href === DOCS_URL ? trackAttrs("dev_docs_click", "footer") : {})} {...(link.href === "/templates" ? trackAttrs("cta_templates_click", "footer") : {})}>
      {body}
    </Link>
  )
}
