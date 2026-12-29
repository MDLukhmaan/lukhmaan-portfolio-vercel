# Portfolio + dashboard: setup (Vercel)

The website is in `site/`. The dashboard is at **/dashboard**. Its server code is one Vercel Function
(`api/index.mjs`, routes in `server/`), and it saves data in Upstash Redis.

## 1. Run it on your computer

```
npm install
npm run dev
```

Open http://localhost:5510 and http://localhost:5510/dashboard. Settings come from `.env.local`,
local data goes to `.data/`. Neither is uploaded.

## 2. Put it on Vercel

1. **Upload the project.** Either double-click `deploy.bat`, or push this folder to GitHub and use
   **Add New > Project** on vercel.com. Leave the Framework Preset as **Other**; `vercel.json` has the rest.
2. **Add the database.** In the project, open **Storage**, choose **Upstash for Redis** from the Marketplace,
   create it on the free plan and connect it to this project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
3. **Add your settings** under **Settings > Environment Variables** (you can paste the lines of `.env.local`):

| Name | Value |
|---|---|
| `ADMIN_EMAIL` | the email you sign in with |
| `ADMIN_PASSWORD_HASH` | from `.env.local`, or `npm run hash-password` |
| `SESSION_SECRET` | from `.env.local` (random text, 32+ characters) |
| `SITE_URL` | your live address, e.g. `https://your-site.vercel.app` |
| `SMTP_USER`, `SMTP_PASS` | Gmail address and 16-letter app password (or use `RESEND_API_KEY` and `MAIL_FROM`) |
| `CONTACT_TO` | optional: send contact-form messages somewhere else |

4. **Redeploy** so the new settings take effect.
5. Open `/dashboard`, sign in, and send yourself a test message from the Contact page.

## How it works

* **Edit → Save** changes your draft only. The draft is kept in your browser until you publish.
* **Preview** opens the site with your draft (only you see it).
* **Publish** makes it live for everyone. The previous live version is kept under **Published versions**
  (the last 15), so you can roll back.
* Every save, add, delete, discard, publish and password change asks "Are you sure?" first.
* Security:
  * Sign-in is locked for 15 minutes after 5 wrong passwords.
  * Sessions last 8 hours.
  * Resetting or changing the password signs out every other device.
  * Reset links work once and expire after 30 minutes.
* Uploads: JPG, PNG, WebP, GIF or PDF, up to 4 MB each.
* **Contact form:** both the Contact page form and the "Let's talk" popup save every message to the dashboard
  **Inbox**, even when email is not set up or fails, and then email it to you. In the Inbox you can:
  * reply by email
  * mark a message read or unread
  * delete a message (it asks first)

  Spam protection:
  * a hidden bot trap
  * a too-fast-to-be-human check
  * 5 messages per 15 minutes from one visitor
* The hero illustrations and page layout are part of the design and are not edited from the dashboard.
  Everything else, meaning all text, lists, projects, pictures, links and the résumé, is editable.
