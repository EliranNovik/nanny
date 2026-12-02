# Engagement email templates (phase 6)

Final marketing/onboarding copy is **not** shipped with the infrastructure.

## Binding model

- Registry: `communication_types.id` (e.g. `WELCOME_GENERAL`)
- Content: `email_templates` rows with `(communication_type_id, locale, version)`
- Send requires `status = 'approved'` plus `subject` + `html_body`

Draft stubs for every type are inserted by `db/sql/175_engagement_communications.sql`.

## Authoring checklist

1. Pick a `communication_types` id from Engagement Center / DB.
2. Update the draft row (or insert a new version):
   - `subject`, `html_body`, `text_body`
   - `locale` (start with `en`; add `he`/`ru`/`fr` as needed)
3. Set `status = 'approved'` only after review.
4. Keep opportunity emails data-driven — never invent local tasks/helpers in static copy.
5. Staging-only: `POST /api/admin/engagement/templates/:typeId/approve-stub` installs placeholder copy.

## Related

See `docs/ENGAGEMENT_CENTER.md` for pause / journey activation order.
