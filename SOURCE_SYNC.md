# Source synchronization

Reviewed on 2026-12-10 against getmcpads source revision `c1b22d03`. The previous review used `3e1c2c8`.

## Synchronized in 2.2.0

- The generative AI performance scope, from commits `5db38f7e` and `5dff1b1d`: the `scope` parameter on `gsc_query_search_analytics`, `gsc_find_losses_gains` and `gsc_validate_query`, its validation (web and Discover only, data from 2026-05-18, no position, no `query` or `searchAppearance` dimension or filter), null positions, the `gsc://compatibility` entry and the `ai-overviews-visibility` recipe. The gateway's matching skill file is hosted content and is not part of this server.
- Google's error status and reason codes, from commit `7b37e170`. Only values shaped like a code are kept, read from a bounded body; the message text is never read.
- The provider-facing part of the token cache, from commits `9e0174f9`, `45e0b296` and the merge `41cd74fe`: renewal five minutes before expiry, and one renewal and retry when the API answers 401. A refused static `GSC_ACCESS_TOKEN` falls back to the refresh credentials when they are set. This server already kept one access token per process, so the gateway's cross-request cache keyed by a hash of the client and refresh token is not needed here.

## Reviewed and not synchronized

- Commit `76afe7b3` migrates the gateway to Zod 4. This server moved to Zod 4 in 2.1.1.
- Commit `7b37e170` otherwise fixes hosted dashboards.

## Kept standalone

- **Two more tools.** `gsc_get_site` and `gsc_get_sitemap` exist here and not in the gateway's inventory. Both are read-only `sites.get` and `sitemaps.get` calls and stay. The other 18 tools match the gateway.
- **Hourly data and aggregation.** The `hour` dimension, `dataState` and `aggregationType` stay. The gateway's generative AI rules name date, page, country and device as supported breakdowns; `hour` is not refused here, and Google decides.
- **Property allowlist.** The gateway receives the selected properties from its database. This server reads them from the optional `GSC_SITE_URLS`.
- **Refused refresh token.** This server has no stored connection, so it remembers an `invalid_grant` or `admin_policy_enforced` refusal for the life of the process and answers every later call with one re-authorization message naming `GSC_REFRESH_TOKEN`.
- **No authorization-code helpers.** They were never wired to a tool here and stay removed.
- **Bounded reporting.** Automatic pagination stays capped at four pages, 100,000 rows and a 30-second total deadline, and provider error text stays out of logs and errors.

## Hosted only

Hosted billing, workspaces, account-selection storage, a second OAuth client per connection, creative galleries, alerts, Google Sheets exports, dashboards, skills, client memory, Launcher files and MCP Apps UI are outside this synchronization.

Validation uses synthetic data and a mocked `fetch`. The generated server-card.json is the source of truth for this revision's tool schemas.

Maintainer: the getmcpads team. Contact: hello@getmcpads.com.
