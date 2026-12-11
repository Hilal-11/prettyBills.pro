<div align="center">

<img src="public/icon.png" alt="PrettyBills logo" width="72" height="72" />

# PrettyBills

### Pretty invoices. Paid faster.

**Free, open-source GST invoicing for Indian freelancers, studios and small businesses.**
Make a GST-ready invoice in 30 seconds, share it on WhatsApp, get paid by UPI, then track every payment, receipt, quote and credit note in one place.

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38BDF8?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](#-contributing)
[![GitHub stars](https://img.shields.io/github/stars/Hilal-11/prettyBills.pro?style=social)](https://github.com/Hilal-11/prettyBills.pro/stargazers)

[Live app](https://pretty-bills-pro.vercel.app) · [Features](#-features) · [Screenshots](#-screenshots) · [Quick start](#-quick-start) · [Tech stack](#-tech-stack) · [Contributing](#-contributing) · [Roadmap](#-roadmap)

<br />

<img src="docs/screenshots/landing.png" alt="PrettyBills landing page" width="100%" />

</div>

---

## 💡 Why PrettyBills?

Most invoicing tools are either built for someone else's tax system, hide basic features behind a paywall, or stamp a watermark on your bill. PrettyBills is made for how business actually works in India:

- **GST done right.** CGST/SGST vs IGST picked from the place of supply, HSN/SAC codes, Bill of Supply, reverse charge, TCS and TDS, round-off and amount in words ("Rupees Twenty-Seven Thousand…").
- **Get paid with UPI.** Every invoice can carry a scan-to-pay UPI QR code with the exact amount due.
- **No signup to start.** Open the editor and make an invoice. Sign in later to save, sync and track.
- **Unlimited invoices, no watermark.** The core product is free, forever.
- **Open source.** Read the code, self-host it, improve it.

---

## ✨ Features

| | |
|---|---|
| 🧾 **Invoice editor** | Live A4 preview side by side with the form. Drag to reorder items, per-line discounts, custom columns, undo/redo, autosave. |
| 🎨 **9 templates** | Folio, Codex, Sumi, Bauhaus, Madhubani, Papyrus (thermal-printer strip), Ziggurat, Lotus and Fresco, each in a white or black page. |
| 🇮🇳 **GST & tax** | Tax invoice / Bill of Supply, IGST or CGST + SGST, HSN/SAC, TCS, TDS, reverse charge, round-off, amount in words. |
| 📲 **UPI QR** | Scan-to-pay QR printed on the invoice and its share page. |
| 📄 **PDF & sharing** | Download pixel-perfect PDFs, or share a public link on WhatsApp or email. |
| 💸 **Payments & receipts** | Record full or partial payments (with TDS) and get a numbered receipt for each one. |
| 🔁 **Quotes & proforma** | Send a quote or proforma, then convert it into an invoice in one click. |
| ↩️ **Credit notes** | Reduce what a client owes with a numbered GST credit note. |
| 📝 **Revisions** | Editing a sent invoice creates a revised version instead of silently changing it. |
| 📊 **Dashboard** | Outstanding, overdue, collected this month and what is due next, with collected-vs-invoiced charts. |
| ⏳ **Balances** | Who owes you, how much and how late: receivables by customer and age. |
| 💳 **Transactions** | Every payment in and refund out, in one list. |
| 🔔 **Notifications** | Hear when clients open your invoices or answer quotes, and when payments fall due, plus a daily summary. |
| 🗂️ **Invoice table** | Filter by status and client, custom views, column sums, CSV export. |
| 👥 **Clients** | Saved clients with addresses, GSTIN and balances. |
| ⌨️ **Keyboard first** | Command palette (<kbd>Ctrl</kbd> + <kbd>K</kbd>) and shortcuts everywhere. |
| 🌗 **Light & dark** | Full dark mode, plus themes. |
| 🧑‍💻 **Developer docs** | An in-app `/developers` page describing how to build on PrettyBills. |

---

## 📸 Screenshots

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/editor-light.png" alt="Invoice editor with live preview" />
      <p align="center"><b>Invoice editor</b>: live preview, UPI QR, GST totals</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/editor-dark.png" alt="Invoice editor in dark mode with a black page" />
      <p align="center"><b>Dark mode</b>: black page template and account menu</p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <img src="docs/screenshots/invoices.png" alt="Invoices list with status, balances and totals" />
      <p align="center"><b>Invoices</b>: drafts, sent, overdue and paid at a glance, with outstanding and collected totals</p>
    </td>
  </tr>
</table>

---

## 🚀 Quick start

### Prerequisites

- **Node.js 20+** and npm
- A free **[Supabase](https://supabase.com)** project (Postgres + Auth)
- *Optional:* Chrome, Edge or Chromium for server-side PDF rendering (Playwright drives it)

### 1. Clone and install

```bash
git clone https://github.com/Hilal-11/prettyBills.pro.git
```

```bash
cd prettyBills.pro && npm install
```

### 2. Configure environment

Create a `.env.local` in the project root:

```bash
# Required: Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Canonical site URL (metadata, share links, emails, auth redirects).
# On Vercel the production URL is used automatically when this is unset.
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Optional: email (invoices are written to ./.data/outbox when unset)
RESEND_API_KEY=
INVOICE_FROM_EMAIL=

# Optional: Pro billing via Razorpay
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
RAZORPAY_PLAN_ID_MONTHLY=
RAZORPAY_PLAN_ID_YEARLY=

# Optional: development helpers
PRETTYBILL_PRO_USER_IDS=        # comma-separated user ids that get Pro for testing
PDF_BROWSER_CHANNEL=            # chrome | msedge | chromium
PRETTYBILL_DATA_DIR=            # local store, defaults to ./.data

# Required in production: protects the daily jobs in vercel.json `crons`.
# Vercel Cron sends it as `Authorization: Bearer $CRON_SECRET`; without it the
# /api/cron routes answer 503 and reminders and notifications never go out.
CRON_SECRET=                    # random string, 16+ letters and digits
```

> Never commit `.env*` files. They are already in `.gitignore`.

### 3. Set up the database

The schema lives in [`supabase/migrations`](supabase/migrations). With the [Supabase CLI](https://supabase.com/docs/guides/cli):

```bash
npx supabase link --project-ref your-project-ref
```

```bash
npx supabase db push
```

Or paste each migration file, in order, into the Supabase SQL editor. The file names start with a date, so sorting by name gives the right order.

### 4. Run it

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and click **Create free invoice**.

### Useful scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm test` | Run unit tests (totals, billing, status, cache) with Node's test runner |

---

## ☁️ Deploy to Vercel

1. Import the repo into [Vercel](https://vercel.com) and add the variables from [step 2](#2-configure-environment).
2. Set `CRON_SECRET` and `SUPABASE_SERVICE_ROLE_KEY`. Without them the daily jobs answer `503` and nothing goes out.
3. Deploy. [`vercel.json`](vercel.json) already sets the region to Mumbai (`bom1`) and two daily cron jobs at 09:00 IST:

| Job | What it does |
|---|---|
| `/api/cron/notifications` | Due-soon, overdue and expired checks, waiting emails and daily summaries |
| `/api/cron/quote-reminders` | Pro: reminds clients two days before a sent quote expires (needs email set up) |

Any other scheduler works too, as long as it sends `Authorization: Bearer $CRON_SECRET`.

---

## 🛠 Tech stack

| Layer | Tools |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) (App Router), [React 19](https://react.dev), TypeScript |
| Styling & UI | [Tailwind CSS 4](https://tailwindcss.com), [shadcn/ui](https://ui.shadcn.com), Base UI, [Motion](https://motion.dev), Lucide icons |
| Data & auth | [Supabase](https://supabase.com) (Postgres, Auth, RLS) |
| State | TanStack Query, Zustand, IndexedDB for offline drafts |
| Forms & validation | React Hook Form, Zod, decimal.js for exact money math |
| Tables & charts | TanStack Table, Recharts |
| Documents | Playwright (HTML → PDF), qrcode |
| Payments & email | Razorpay, Resend |
| Hosting | [Vercel](https://vercel.com) |

---

## 📁 Project structure

```text
app/
  (app)/            signed-in app: dashboard, invoices, clients, quotes,
                    payments, receipts, credit-notes, templates
  api/              route handlers (invoices, payments, billing, cron, public links…)
  i/ q/ r/ cn/      public share pages for invoices, quotes, receipts, credit notes
  print/            print-ready pages used to render PDFs
  page.tsx          landing page
components/         UI by area (invoice-editor, dashboard, landing, ui…)
config/             feature flags (features.ts) and TDS sections
lib/
  invoice/          templates, totals, formatting, UPI, validation
  billing/          money, GST/TDS, ledger, statuses, quotes, credit notes
  client/           local-first store and sync
  server/           PDF rendering, storage, billing helpers
supabase/migrations SQL schema
public/             static assets
```

New to the codebase? Good places to start:

- `lib/invoice/totals.ts`: how every rupee on an invoice is calculated (with tests).
- `lib/invoice/templates.ts`: the template registry. Adding a template starts here.
- `config/features.ts`: one switch per feature (`live`, `soon`, `hidden`).

---

## 🤝 Contributing

Contributions of every size are welcome: bug fixes, new invoice templates, translations, docs, design polish.

1. **Fork** the repo and create a branch: `git checkout -b feat/my-change`
2. **Install and run** locally (see [Quick start](#-quick-start)).
3. **Make your change.** Keep PRs focused on one thing.
4. **Check it:** `npm run lint` and `npm test` should pass.
5. **Open a pull request** describing what changed and why. Screenshots help for UI changes.

**Ideas for a first PR**

- Design a new invoice template
- Add a language (Hindi, Urdu, Tamil…); the Languages feature is marked *Soon*
- Improve accessibility or mobile layouts
- Add tests around GST, TDS or round-off edge cases
- Fix a bug from the [issues](https://github.com/Hilal-11/prettyBills.pro/issues) page

Read the full **[contributing guide](CONTRIBUTING.md)** for setup details, coding guidelines and the PR process. By taking part you agree to our **[Code of Conduct](CODE_OF_CONDUCT.md)**.

Found a bug or have an idea? [Open an issue](https://github.com/Hilal-11/prettyBills.pro/issues/new).
For security problems, please follow our **[security policy](SECURITY.md)** and report privately instead of opening a public issue. Accessibility barriers? See **[ACCESSIBILITY.md](ACCESSIBILITY.md)**.

---

## 🗺 Roadmap

- [x] GST invoices with 9 templates and UPI QR
- [x] Dashboard, clients, payments and receipts
- [x] Quotes, proforma and credit notes
- [x] TDS on payments
- [x] Notifications, daily summaries and quote expiry reminders
- [ ] [Recurring invoices](https://github.com/Hilal-11/prettyBills.pro/issues/25)
- [ ] [Automatic payment reminders](https://github.com/Hilal-11/prettyBills.pro/issues/26)
- [ ] [Online payment links](https://github.com/Hilal-11/prettyBills.pro/issues/27)
- [ ] [GST reports and GSTR-1 export](https://github.com/Hilal-11/prettyBills.pro/issues/23)
- [ ] [Invoices in Hindi and other languages](https://github.com/Hilal-11/prettyBills.pro/issues/30)
- [ ] [Team members and roles](https://github.com/Hilal-11/prettyBills.pro/issues/32)
- [ ] [Public API with API keys](https://github.com/Hilal-11/prettyBills.pro/issues/33)

See the full **[🗺️ Roadmap issue](https://github.com/Hilal-11/prettyBills.pro/issues/36)** and the [good first issues](https://github.com/Hilal-11/prettyBills.pro/labels/good%20first%20issue).

---

## ⭐ Support the project

If PrettyBills saves you time, **give it a star**. It helps other freelancers and small businesses find it.

[![Star on GitHub](https://img.shields.io/github/stars/Hilal-11/prettyBills.pro?style=for-the-badge&logo=github)](https://github.com/Hilal-11/prettyBills.pro/stargazers)

You can also share it with someone who still makes invoices in Word or Excel.

---

## 📜 License

PrettyBills is licensed under the **[GNU AGPL v3](LICENSE)**. You may use, modify and self-host it; if you run a modified version as a public service, you must share your source code under the same license.

<div align="center">
<br />
Made with ❤️ in India by <a href="https://github.com/Hilal-11">Hilal</a> and contributors.
<br /><br />
<a href="https://x.com/Hilal3884871845">X</a> · <a href="https://instagram.com/hilal_11_n">Instagram</a> · <a href="https://www.linkedin.com/in/hilal-ab5466347/">LinkedIn</a>
</div>
