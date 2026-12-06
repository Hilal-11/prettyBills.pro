import { Noto_Sans_Arabic, Noto_Sans_Devanagari, Playfair_Display, Space_Grotesk } from "next/font/google"

/**
 * Extra typefaces for invoice documents (Design → Typography) and the scripts
 * of the invoice languages: Devanagari for Hindi, Arabic script for Urdu and Arabic.
 * Not preloaded: the browser (and the PDF renderer) fetches a face only when a
 * document uses it. Chinese uses the system's CJK font (see lib/invoice/design.ts).
 */
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-doc-playfair", display: "swap", preload: false })
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-doc-grotesk", display: "swap", preload: false })
const deva = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--font-doc-deva", display: "swap", preload: false, adjustFontFallback: false })
const arabic = Noto_Sans_Arabic({ subsets: ["arabic"], variable: "--font-doc-arabic", display: "swap", preload: false, adjustFontFallback: false })

export const docFontVars = [playfair, grotesk, deva, arabic].map((f) => f.variable).join(" ")
