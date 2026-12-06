# Security Policy

PrettyBills handles invoices, client details and payment records, so we take
security seriously. Thank you for helping keep our users safe.

## Supported versions

PrettyBills is deployed continuously from the `main` branch. Only the latest
code on `main` (and the hosted app built from it) receives security fixes.

| Version        | Supported |
| -------------- | --------- |
| `main` (latest) | ✅        |
| Older commits / forks | ❌  |

## Reporting a vulnerability

**Please do not open a public issue, discussion or pull request for security
problems.**

Report it privately through GitHub:

1. Go to the [Security tab](https://github.com/Hilal-11/prettyBills.pro/security)
   of this repository.
2. Click **Report a vulnerability**.
3. Describe the issue, the affected route or file, steps to reproduce, and the
   impact you expect.

You can expect:

- An acknowledgement within **3 working days**.
- An initial assessment within **7 days**.
- A fix, or a plan for one, as soon as the severity allows. We will keep you
  updated and credit you in the advisory unless you prefer to stay anonymous.

## Scope

In scope:

- Authentication and session handling (Supabase Auth, password reset, OAuth callback)
- Access control: reading or changing another user's invoices, clients, payments or files
  (Row Level Security bypasses)
- Public share links (`/i`, `/q`, `/r`, `/cn`, `/print`) leaking data they should not
- Payment and billing flows (Razorpay webhooks, plan upgrades)
- Injection (SQL, XSS, HTML/PDF injection), SSRF, secrets exposure

Out of scope:

- Findings that need a compromised device or browser
- Missing security headers with no demonstrated impact
- Denial of service through volume, rate limiting or spam
- Vulnerabilities in third-party services themselves (report those upstream)

## Safe harbor

We will not take action against anyone who researches and reports in good
faith: avoid accessing or modifying other users' data, avoid degrading the
service, and give us reasonable time to fix the issue before disclosing it.
