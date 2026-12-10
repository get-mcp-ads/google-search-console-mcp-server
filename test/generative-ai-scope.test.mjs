/**
 * The generativeAi scope of searchAnalytics.query: Google answers 400 when it
 * meets the query or searchAppearance dimension, or a filter on either, and
 * returns no average position. Those requests are refused before any call.
 */
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { GSCClient } from "../src/platforms/gsc/gscClient.ts";
import { planGSCQuery } from "../src/platforms/gsc/queryPlanner.ts";
import { validateGSCQuerySelection } from "../src/platforms/gsc/compatibilityRules.ts";
import { flattenSearchAnalyticsResponse } from "../src/platforms/gsc/types.ts";

const originalFetch = globalThis.fetch;
const originalError = console.error;
afterEach(() => { globalThis.fetch = originalFetch; console.error = originalError; });

const range = { startDate: "2026-11-01", endDate: "2026-11-28" };

test("the scope reaches the request and position is dropped with a warning", () => {
  const plan = planGSCQuery({ siteUrl: "sc-domain:example.com", dimensions: ["page"], scope: "generativeAi", dateRange: range, metrics: ["clicks", "position"] });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.request.scope, "generativeAi");
  assert.ok(plan.warnings.some((w) => /dropped: position/.test(w)));
});

test("query and searchAppearance breakdowns and filters are refused", () => {
  const byQuery = planGSCQuery({ siteUrl: "sc-domain:example.com", dimensions: ["query"], scope: "generativeAi", dateRange: range });
  assert.ok(byQuery.errors.some((e) => /does not support the query dimension/.test(e)));
  const filtered = planGSCQuery({ siteUrl: "sc-domain:example.com", dimensions: ["page"], scope: "generativeAi", dateRange: range, filters: [{ field: "query", operator: "contains", value: "shoes" }] });
  assert.ok(filtered.errors.some((e) => /does not support filters on query/.test(e)));
  const sorted = planGSCQuery({ siteUrl: "sc-domain:example.com", dimensions: ["page"], scope: "generativeAi", dateRange: range, orderBy: "position" });
  assert.ok(sorted.errors.some((e) => /orderBy 'position'/.test(e)));
});

test("search types and dates outside the scope are refused", () => {
  assert.ok(validateGSCQuerySelection(["page"], "image", range, "generativeAi").errors.some((e) => /'web' and 'discover'/.test(e)));
  assert.ok(validateGSCQuerySelection(["date"], "web", { startDate: "2026-04-01", endDate: "2026-04-30" }, "generativeAi").errors.some((e) => /starts on 2026-05-18/.test(e)));
  const overall = validateGSCQuerySelection(["query"], "web", range, "overall");
  assert.deepEqual(overall.errors, []);
});

test("a missing position reads as null, not zero", () => {
  const rows = flattenSearchAnalyticsResponse({ rows: [{ keys: ["https://example.com/"], clicks: 3, impressions: 10, ctr: 0.3 }] }, ["page"]);
  assert.equal(rows[0].position, null);
});

test("an API error carries Google's reason code, never its message", async () => {
  const logs = [];
  console.error = (...args) => logs.push(args);
  globalThis.fetch = async () => Response.json({ error: { status: "INVALID_ARGUMENT", message: "private https://private.example/ text", errors: [{ reason: "badRequest" }] } }, { status: 400 });
  await assert.rejects(new GSCClient("token").getSite("sc-domain:example.com"), (error) => {
    assert.equal(error.message, "GSC API rejected the request (badRequest).");
    return true;
  });
  const logged = JSON.stringify(logs);
  assert.match(logged, /INVALID_ARGUMENT/);
  assert.doesNotMatch(logged, /private/);
});

test("a 401 asks for a new token once and retries", async () => {
  const seen = [];
  globalThis.fetch = async (_url, init) => {
    seen.push(init.headers.Authorization);
    if (init.headers.Authorization === "Bearer old") return Response.json({ error: { status: "UNAUTHENTICATED" } }, { status: 401 });
    return Response.json({ siteUrl: "sc-domain:example.com", permissionLevel: "siteOwner" });
  };
  console.error = () => undefined;
  let renewals = 0;
  const client = new GSCClient("old", undefined, async () => { renewals += 1; return "new"; });
  await client.getSite("sc-domain:example.com");
  assert.deepEqual(seen, ["Bearer old", "Bearer new"]);
  assert.equal(renewals, 1);

  seen.length = 0;
  const stuck = new GSCClient("old", undefined, async () => "old");
  await assert.rejects(stuck.getSite("sc-domain:example.com"), /authorization failed/);
  assert.equal(seen.length, 2);
});
