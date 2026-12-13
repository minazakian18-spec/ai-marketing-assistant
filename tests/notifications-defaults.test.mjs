import test from "node:test";
import assert from "node:assert/strict";
import { effectiveEnabled, defaultEnabled, isAlwaysOn } from "../src/lib/notification-defaults.ts";
import { notificationEvents } from "../src/lib/security.ts";

test("important e-mails are on by default, the rest only in Mafix", () => {
  for (const e of ["payment_failed", "payment_succeeded", "subscription_changed", "weekly_insights", "integration_disconnected"]) assert.ok(defaultEnabled(e, "EMAIL"), e);
  assert.equal(defaultEnabled("new_review", "EMAIL"), false);
  assert.ok(notificationEvents.every((e) => defaultEnabled(e, "IN_APP")));
});

test("a saved choice wins, except for security e-mails", () => {
  const saved = [
    { event_type: "weekly_insights", channel: "EMAIL", enabled: false },
    { event_type: "password_changed", channel: "EMAIL", enabled: false },
  ];
  assert.equal(effectiveEnabled(saved, "weekly_insights", "EMAIL"), false);
  assert.equal(effectiveEnabled(saved, "password_changed", "EMAIL"), true);
  assert.ok(isAlwaysOn("security_alert", "EMAIL"));
});

test("every new event can be saved as a preference", () => {
  for (const e of ["weekly_insights", "payment_succeeded", "password_changed"]) assert.ok(notificationEvents.includes(e), e);
});
