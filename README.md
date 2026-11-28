# Beyond SMP Applications

Static application frontend and Vercel serverless API.

## Discord OAuth setup

In the Discord Developer Portal, add this exact OAuth2 redirect URL to the existing Beyond SMP application:

`https://apply.beyond-smp.com/api/auth/callback`

Enable the `identify` and `guilds.members.read` OAuth scopes (the sign-in endpoint requests these).

Configure these Vercel environment variables for **Production, Preview and Development** as appropriate:

- `DISCORD_CLIENT_ID` — Discord OAuth application client ID.
- `DISCORD_CLIENT_SECRET` — Discord OAuth application client secret.
- `DISCORD_REDIRECT_URI` — `https://apply.beyond-smp.com/api/auth/callback`.
- `DISCORD_GUILD_ID` — Beyond SMP Discord server ID.
- `DISCORD_BOT_TOKEN` — bot token for checking the applicant's current server membership and roles at submission time. Keep this secret; never put it in frontend code.
- `SESSION_SECRET` — a long, random secret used to sign the HttpOnly login cookie.
- `DATABASE_URL` — existing Neon connection string.
- `APPLICATION_WEBHOOK_URL` — existing Discord Forum webhook URL.

The login callback checks that the applicant belongs to the configured Discord server and stores their Discord identity and roles in a signed, HttpOnly session cookie. The submission API re-checks membership using the bot API before saving the application.

## Staff Portal decision notifications

The Staff Portal's Render service must also have `APPLICATION_WEBHOOK_URL` set to the same Discord Forum webhook URL. It uses the saved forum thread ID to post the accept/deny result into the original application thread. Do not put the webhook URL in browser-side code.

The application database row stores the Discord thread ID inside its answers JSON under `_discord_thread_id`. The Staff Portal filters this internal field from the displayed answers.

## Deploy

Vercel deploys the Applications project from GitHub. The Staff Portal deploys separately from its own repository. Environment variables must be configured in their respective hosting services before the new sign-in and decision-notification flows can work.
