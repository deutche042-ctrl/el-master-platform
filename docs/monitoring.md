# Monitoring And Alerts

## Browser Errors

Sentry is enabled when `VITE_SENTRY_DSN` is present. If Sentry is not configured in a live Supabase deployment, client errors are stored in `public.client_error_events` with a sanitized context. In demo mode, errors stay in local storage and are not written to the production table.

## Cloudflare Workers

Observability is enabled in `wrangler.toml` with full head sampling. Use Cloudflare Workers Logs and Traces for:

- `/api/health` failures.
- Unauthorized spikes on `/api/video/sign`.
- Unexpected Worker exceptions.

## Required Alerts

Create these alerts in Sentry or Cloudflare:

1. Any new production error.
2. More than 3 errors in 5 minutes.
3. `/api/health` returning non-200.
4. Repeated `signing_not_configured` or `cdn_not_configured` Worker error logs.

Send alerts to the owner email and, if available, a Slack or WhatsApp webhook.
