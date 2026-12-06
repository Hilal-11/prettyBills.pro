# Contributing to PrettyBills

First off, thank you for taking the time to contribute! 🎉
PrettyBills is free, open-source GST invoicing for Indian freelancers and small
businesses, and every bug report, idea, template and pull request makes it
better for them.

By taking part you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Table of contents

- [Ways to contribute](#ways-to-contribute)
- [Reporting bugs](#reporting-bugs)
- [Suggesting features](#suggesting-features)
- [Your first code contribution](#your-first-code-contribution)
- [Local setup](#local-setup)
- [Project structure](#project-structure)
- [Coding guidelines](#coding-guidelines)
- [Commit messages](#commit-messages)
- [Pull request process](#pull-request-process)
- [Security issues](#security-issues)

## Ways to contribute

- 🐛 Report bugs and confirm existing ones
- 💡 Suggest features and improvements
- 🎨 Design a new invoice template
- 🌐 Help translate PrettyBills (Hindi, Urdu, Tamil, Bengali…)
- ♿ Improve accessibility and mobile layouts
- 🧪 Add tests for GST, TDS, TCS and round-off edge cases
- 📝 Improve docs and the README
- ⭐ Star the repo and share it with someone who still bills in Excel

## Reporting bugs

Before opening an issue, [search existing issues](https://github.com/Hilal-11/prettyBills.pro/issues)
to avoid duplicates. Then use the **Bug report** template and include:

- What you did, what you expected and what happened
- Steps to reproduce, ideally on a fresh invoice
- Screenshots or a screen recording
- Browser, OS and whether you were signed in

**Never include real client data, GSTINs, bank details or API keys** in an issue.

## Suggesting features

Use the **Feature request** template. Explain the problem you are trying to
solve first, then your proposed solution. For bigger ideas, start a
[Discussion](https://github.com/Hilal-11/prettyBills.pro/discussions) so we can
agree on the approach before anyone writes code.

## Your first code contribution

Look for issues labelled
[`good first issue`](https://github.com/Hilal-11/prettyBills.pro/labels/good%20first%20issue)
or [`help wanted`](https://github.com/Hilal-11/prettyBills.pro/labels/help%20wanted).
Comment on the issue to say you're working on it, so nobody duplicates the work.

## Local setup

**Prerequisites:** Node.js 20+, npm, and a free [Supabase](https://supabase.com) project.

1. Fork the repo and clone your fork:

   ```bash
   git clone https://github.com/<your-username>/prettyBills.pro.git
   cd prettyBills.pro
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Create `.env.local` with at least:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ```

   See the [README](README.md#2-configure-environment) for the optional
   variables (email, Razorpay, PDF rendering).

4. Apply the database schema from `supabase/migrations`:

   ```bash
   npx supabase link --project-ref your-project-ref
   npx supabase db push
   ```

5. Start the dev server and open http://localhost:3000:

   ```bash
   npm run dev
   ```

> **Note:** this project uses Next.js 16, which has breaking changes from
> older versions. Check the guides in `node_modules/next/dist/docs/` before
> changing routing, caching or config.

## Project structure

| Path | What lives there |
|---|---|
| `app/(app)/` | Signed-in app: dashboard, invoices, clients, quotes, payments, receipts, credit notes, templates |
| `app/api/` | Route handlers |
| `app/i`, `app/q`, `app/r`, `app/cn` | Public share pages |
| `components/` | UI, grouped by feature; shared primitives in `components/ui` |
| `lib/invoice/` | Templates, totals, formatting, UPI, validation |
| `lib/billing/` | Money, GST/TDS, ledger, statuses, quotes, credit notes |
| `config/features.ts` | Feature flags (`live`, `soon`, `hidden`) |
| `supabase/migrations/` | SQL schema |

**Adding an invoice template?** Start in `lib/invoice/templates.ts`, follow an
existing template, and check it in both white and black page modes and in the
PDF export.

## Coding guidelines

- **TypeScript everywhere.** Avoid `any`; validate input with Zod.
- **Money is exact.** Use the helpers in `lib/billing/money.ts` / `decimal.js`,
  never floating-point maths for amounts.
- **Keep GST correct.** Changes to totals, tax or rounding need tests in
  `lib/**/*.test.ts`.
- **Reuse UI primitives** from `components/ui` and Tailwind tokens instead of
  hard-coded colours. Check light and dark mode.
- **Accessible by default.** Keyboard reachable, labelled controls, visible focus.
  See [ACCESSIBILITY.md](ACCESSIBILITY.md).
- **Database changes** go in a new, timestamped file in `supabase/migrations/`
  with Row Level Security policies. Never edit an existing migration.
- **No secrets in code.** Use environment variables.

Before pushing, run:

```bash
npm run lint
npm test
npm run build
```

## Commit messages

We follow [Conventional Commits](https://www.conventionalcommits.org):

```
feat: add Hindi translation for invoice labels
fix(editor): keep discount when reordering items
docs: explain Razorpay setup
```

Common types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `perf`.

## Pull request process

1. Create a branch from `main`: `git checkout -b feat/short-description`.
2. Keep the PR focused on one change. Small PRs are reviewed faster.
3. Fill in the pull request template, link the issue (`Closes #123`) and add
   screenshots for any UI change (light **and** dark).
4. Make sure lint, tests and build pass.
5. A maintainer will review. Please respond to feedback; we may suggest changes
   before merging.
6. Once approved, a maintainer will squash-merge your PR. 🎉

## Security issues

Please **do not** report security vulnerabilities in public issues. Follow
[SECURITY.md](SECURITY.md) instead.

## License

By contributing, you agree that your contributions will be licensed under the
[GNU AGPL v3](LICENSE), the same license as the project.
