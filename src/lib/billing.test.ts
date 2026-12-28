import Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { PLUS, hasRoom, hasSubscription, planSummary, subscriptionRecord, trialEnd, type Plan, type StripeSubscription } from "./billing";

const FAMILY = "0b7c6a8e-3f1d-4a2b-9c5e-1d2f3a4b5c6d";

const subscription = (over: Partial<StripeSubscription> = {}): StripeSubscription => ({
  id: "sub_123",
  customer: "cus_123",
  status: "active",
  metadata: { family_id: FAMILY },
  cancel_at_period_end: false,
  cancel_at: null,
  items: { data: [{ current_period_end: 1801958400, price: { recurring: { interval: "month" } } }] },
  ...over,
});

const plan = (over: Partial<Plan> = {}): Plan => ({
  plus: false,
  enforced: true,
  starts_at: "2027-01-01T05:00:00Z",
  free_people: 2,
  people: 1,
  comped: false,
  status: null,
  interval: null,
  renews_on: null,
  cancels: null,
  customer: null,
  ...over,
});

describe("the price", () => {
  it("is $6.99 a month or $59 a year, and safety stays free", () => {
    expect(PLUS.monthly).toBe("$6.99");
    expect(PLUS.yearly).toBe("$59");
    expect(PLUS.free).toMatch(/emergency card/);
    expect(PLUS.free).toMatch(/Medicines today/);
  });
});

describe("subscriptionRecord", () => {
  it("keeps what the database needs from a Stripe subscription", () => {
    expect(subscriptionRecord(subscription(), 1798761600)).toEqual({
      family: FAMILY,
      customer: "cus_123",
      subscription: "sub_123",
      sub_status: "active",
      sub_interval: "month",
      period_end: new Date(1801958400 * 1000).toISOString(),
      cancelling: false,
      event_at: new Date(1798761600 * 1000).toISOString(),
    });
  });

  it("notices a yearly plan, a cancellation and an expanded customer", () => {
    const r = subscriptionRecord(
      subscription({ customer: { id: "cus_9" }, cancel_at: 1801958400, items: { data: [{ price: { recurring: { interval: "year" } } }] } }),
      1,
    );
    expect(r).toMatchObject({ customer: "cus_9", sub_interval: "year", cancelling: true, period_end: null });
  });

  it("ignores subscriptions that were not started from Josiah Care", () => {
    expect(subscriptionRecord(subscription({ metadata: {} }), 1)).toBeNull();
    expect(subscriptionRecord(subscription({ metadata: { family_id: "'; drop table" } }), 1)).toBeNull();
  });

  it("reads a real signed webhook, and refuses one with the wrong signature", () => {
    const stripe = new Stripe("sk_test_unused");
    const secret = "whsec_test";
    const payload = JSON.stringify({
      id: "evt_1",
      object: "event",
      type: "customer.subscription.updated",
      created: 1798761600,
      data: { object: { object: "subscription", ...subscription({ status: "trialing" }) } },
    });
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
    const event = stripe.webhooks.constructEvent(payload, header, secret);
    expect(subscriptionRecord(event.data.object as unknown as StripeSubscription, event.created)?.sub_status).toBe("trialing");
    expect(() => stripe.webhooks.constructEvent(payload, header, "whsec_other")).toThrow();
    expect(() => stripe.webhooks.constructEvent(payload.replace("trialing", "active"), header, secret)).toThrow();
  });
});

describe("trialEnd", () => {
  const now = new Date("2026-12-20T12:00:00Z");
  it("waits for the day Plus begins", () => {
    expect(trialEnd("2027-01-01T05:00:00Z", now)).toBe(Date.parse("2027-01-01T05:00:00Z") / 1000);
  });
  it("charges straight away once Plus has begun, or within Stripe's 48 hours", () => {
    expect(trialEnd("2026-12-21T12:00:00Z", now)).toBeUndefined();
    expect(trialEnd("2026-12-01T00:00:00Z", now)).toBeUndefined();
    expect(trialEnd(null, now)).toBeUndefined();
  });
});

describe("planSummary", () => {
  it("says what the Care Circle has, in plain words", () => {
    expect(planSummary(plan({ enforced: false, plus: true }))).toBe("Everything is free until December 31, 2026. Josiah Care Plus begins January 1, 2027.");
    expect(planSummary(plan())).toBe("Josiah Care Free: you and one more person.");
    expect(planSummary(plan({ comped: true, plus: true }))).toMatch(/with our thanks/);
    expect(planSummary(plan({ plus: true, status: "active", interval: "year", renews_on: "2027-12-01T12:00:00Z" }))).toBe(
      "Josiah Care Plus, $59 a year. Renews December 1, 2027.",
    );
    expect(planSummary(plan({ plus: true, status: "active", cancels: true, renews_on: "2027-02-01T12:00:00Z" }))).toBe(
      "Josiah Care Plus until February 1, 2027. It will not renew.",
    );
    expect(planSummary(plan({ plus: true, status: "trialing", interval: "month", renews_on: "2027-01-01T05:00:00Z" }))).toBe(
      "Josiah Care Plus, $6.99 a month. Free until January 1, 2027, then the first payment.",
    );
    expect(planSummary(plan({ plus: true, status: "past_due" }))).toMatch(/update the card/);
  });
  it("never uses alarm words", () => {
    for (const p of [plan(), plan({ status: "past_due" }), plan({ status: "canceled" })]) expect(planSummary(p)).not.toMatch(/!|urgent|warning|failed/i);
  });
});

describe("hasRoom and hasSubscription", () => {
  it("lets Free have the owner and one more person, counting invitations", () => {
    expect(hasRoom(plan({ people: 1 }), 0)).toBe(true);
    expect(hasRoom(plan({ people: 1 }), 1)).toBe(false);
    expect(hasRoom(plan({ people: 5, plus: true }), 3)).toBe(true);
  });
  it("sends a paying owner to manage the plan instead of paying twice", () => {
    expect(hasSubscription({ status: "active" })).toBe(true);
    expect(hasSubscription({ status: "trialing" })).toBe(true);
    expect(hasSubscription({ status: "canceled" })).toBe(false);
    expect(hasSubscription({ status: null })).toBe(false);
  });
});

describe("the launch offer", () => {
  it("is free through the day before Plus begins", () => {
    const begins = new Date(`${PLUS.begins} 00:00 UTC`);
    const last = new Date(`${PLUS.freeThrough} 00:00 UTC`);
    expect(begins.getTime() - last.getTime()).toBe(24 * 60 * 60 * 1000);
  });
});
