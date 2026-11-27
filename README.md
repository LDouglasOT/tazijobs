# JobLink — WhatsApp job portal

Job seekers and employers do everything inside WhatsApp. Admins link numbers (QR scan), approve jobs, set prices and watch payments in a React dashboard.

```
server/   Node.js + Express + TypeScript, Postgres, Socket.IO, @sasa-dev/void-baileys
client/   React + Vite + Tailwind admin dashboard
```

## Run it

```bash
npm install
cp server/.env.example server/.env      # set DATABASE_URL, JWT_SECRET, admin login, MarzPay keys
npm run migrate && npm run seed         # tables, admin user, fields/sub-fields, job questions
npm run dev                             # API :4000, dashboard :5173
```

1. Sign in at http://localhost:5173 (ADMIN_EMAIL / ADMIN_PASSWORD).
2. **WhatsApp numbers → Add number**, then scan the QR: WhatsApp → Linked devices → Link a device. A pairing-code option is there if a camera isn't handy. Add as many numbers as you like.
3. Message the number from another phone: say *hi*.

Production: `npm run build && npm start` (the API serves the built dashboard). Keep `AUTH_DIR` on a persistent disk — it holds the WhatsApp logins. Put the API behind HTTPS and set `PUBLIC_URL` so MarzPay can reach `/api/webhooks/marzpay`.

## What people can do in the bot

**Employers:** company profile · post a job (field → sub-field → questions, any depth) · preview and publish · my jobs (applicants, close/reopen) · shortlist / decline / hire (candidate is notified) · find talent (multi-select fields, location, experience) · invite a candidate to a job · invitations sent.

**Job seekers:** create a profile and pay by Mobile Money (default UGX 10,000 / 30 days, capped at 10,000) · search jobs with **multi-select fields, sub-fields and job types** · save jobs · apply with a note · track applications · accept or decline invitations · job alerts for chosen fields · hide or delete profile.

Everything works with buttons and lists; if someone's WhatsApp can't render them, the bot falls back to numbered options ("reply 2"). Typing *menu* anywhere returns home, *STOP* opts out.

**Multi-select in a chat:** WhatsApp lists are single-tap, so the bot shows ✅ / ⬜ options; each tap toggles one and *Done* finishes. Long lists page automatically.

**Dynamic job forms:** Dashboard → *Fields & forms*. Questions on "Questions for every job" are asked for all jobs; questions on a field or sub-field are asked for it and everything beneath it (seeded: tech stack for Software Development, permit class for Drivers, qualification for Accounting…).

## Money rules

- Profile active ⇒ seeker can apply, is searchable and can receive invites. Expires after the period; a reminder goes out 3 days before.
- Employer posting fee is **0 by default** (Settings → Job posting fee). If set, the bot charges before the job goes live.
- Payments: bot asks which MTN/Airtel number to charge → MarzPay prompt → webhook marks success → profile/job activates → WhatsApp confirmation. A once-a-minute poller covers missed webhooks.
- No MarzPay keys set? Payments auto-succeed after 8 s so you can test locally.

## TAZIJOBS PIPELINE

- **Field operators:** add a number in **Field operators**; that phone gets a dedicated operator menu on WhatsApp (post skilled/unskilled jobs, my jobs, performance). Operators are recognised by phone and their jobs are monitored (views, applicants, paid, hired).
- **Per-job application fee:** set when the job is first posted (or in **Jobs → edit**), admin-editable. Seekers see a limited preview first, then pay by Mobile Money to unlock full details and apply.
- **Required documents:** attach document requirements in **Jobs → edit**; seekers are prompted to submit each one after paying.
- **Skilled & unskilled** jobs share one menu, distinguished by a skill level you can filter in the dashboard.

## Other features

Job moderation toggle · verified-employer badge · featured jobs · job reports · expiry and deadline handling · new-job alerts to matching subscribers · broadcasts with opt-out · per-day invite limits · banning users · outbound pacing and typing indicators to reduce ban risk · analytics (revenue, signups, jobs, applications, top fields).

## Before going live — check these

- **MarzPay:** `server/src/services/marzpay.ts` follows MarzPay's public SDK shape (Basic auth, `POST /collect-money`, `callback_url`). Confirm paths, field names, status values and the webhook signature header against https://wallet.wearemarz.com/documentation. All of it lives in that one file.
- **WhatsApp:** Baileys-style libraries are unofficial. Use dedicated numbers, don't blast, and expect occasional re-linking. For heavy volume consider the official WhatsApp Business API.
- Change `JWT_SECRET` and the seeded admin password.
