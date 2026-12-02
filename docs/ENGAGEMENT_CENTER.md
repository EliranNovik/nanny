# Tebnu Engagement Center

Configurable lifecycle / engagement infrastructure for onboarding and future journeys.

## Apply database migrations

Run in Supabase SQL Editor, in order:

1. `db/sql/173_engagement_foundation.sql`
2. `db/sql/174_engagement_journeys.sql`
3. `db/sql/175_engagement_communications.sql`

## Environment

| Variable | Purpose |
|----------|---------|
| `RESEND_API_KEY` | Email delivery (shared with contact form) |
| `CONTACT_FROM_EMAIL` | Optional verified `@tebnu.com` from address |
| `RESEND_WEBHOOK_SECRET` | Optional webhook HMAC / shared secret |
| `PUSH_CRON_SECRET` | Also used by in-process scheduler that runs the engagement worker |

## Safety defaults

- Global **emergency pause** defaults to **ON** (`communication_settings.emergency_pause`).
- Journey **New User Onboarding** seeds as **paused**.
- Email templates seed as **draft** with no body — decision engine returns `BLOCK` / `template_not_approved` until an **approved** template exists.
- Simulation never sends mail.

## Admin UI

- `/admin/engagement` — overview, journeys, simulator, logs, pause control
- `/admin/engagement/journeys/:id` — checkpoint config
- `/admin/engagement/users/:userId` — timeline + simulate

## API

| Method | Path | Auth |
|--------|------|------|
| POST | `/api/engagement/events` | User |
| POST | `/api/engagement/heartbeat` | User |
| POST | `/api/engagement/enroll-onboarding` | User |
| GET/PATCH | `/api/engagement/preferences` | User |
| POST | `/api/engagement/process` | Cron secret |
| POST | `/api/engagement/webhooks/resend` | Public (optional secret) |
| * | `/api/admin/engagement/*` | Admin |

## Activating production sends

1. Apply migrations.
2. Approve real email templates (or use admin `POST /api/admin/engagement/templates/:typeId/approve-stub` only for staging tests).
3. Turn off emergency pause in Engagement Center.
4. Set journey status to `active`.
5. Confirm Resend domain + webhook endpoint.

## Template authoring (phase 6)

Templates live in `email_templates` keyed by `communication_types.id`.

Required for send:

- `status = 'approved'`
- non-empty `subject` and `html_body`

Do not invent local opportunities in copy — opportunity emails must be filled from live DB payloads at send time (worker payload / future template variables).
