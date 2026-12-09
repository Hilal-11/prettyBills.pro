import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PrettyBills — Free GST Invoice Maker",
    short_name: "PrettyBills",
    description: "Make a GST-ready invoice in 30 seconds, share it on WhatsApp and get paid by UPI.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/favicon.ico", sizes: "any", type: "image/x-icon" },
      { src: "/icon.png", sizes: "520x486", type: "image/png" },
    ],
  }
}
