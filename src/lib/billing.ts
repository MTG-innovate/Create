// Josiah Care Plus: what it costs, what it includes, and how a Stripe
// subscription becomes a row the database keeps. Nothing here talks to Stripe;
// see src/lib/stripe.ts for that.

export const PLUS = {
  name: "Josiah Care Plus",
  monthly: "$6.99",
  yearly: "$59",
  /** What Plus adds to Free, in the words families see. */
  includes: [
    "Your whole Care Circle, each person seeing only what you choose",
    "Nurse texts and visit summaries sorted for you, checked by you before they save",
    "Reminders on each person's phone for visits and the night feed",
    "Visit sheets, ready to show, print or copy",
    "The journey: weight over time, and every win",
  ],
  /** What stays free forever. Safety is never behind a payment. */
  free: "Visits, feeds, diapers, sleep, the diary, medicines and the Medicines today checklist, the emergency card, and you plus one more person.",
  /**
   * The launch offer, as the public pages word it. Keep these in step with
   * private.billing.plus_starts_at (midnight New York on `begins`).
   */
  freeThrough: "January 31, 2027",
  begins: "February 1, 2027",
} as const;

/** The Care Circle's plan, as public.family_plan returns it. */
export type Plan = {
  plus: boolean;
  enforced: boolean;
  starts_at: string | null;
  free_people: number;
  people: number;
  comped: boolean;
  status: string | null;
  /** Only owners see the rest. */
  interval: "month" | "year" | null;
  renews_on: string | null;
  cancels: boolean | null;
  customer: string | null;
};

/** A Stripe subscription, only the parts Josiah Care keeps. */
export type StripeSubscription = {
  id: string;
  customer: string | { id: string };
  status: string;
  metadata: Record<string, string> | null;
  cancel_at_period_end: boolean;
  cancel_at: number | null;
  items: { data: { current_period_end?: number; price: { recurring: { interval: string } | null } }[] };
};

export type SubscriptionRecord = {
  family: string;
  customer: string;
  subscription: string;
  sub_status: string;
  sub_interval: "month" | "year" | null;
  period_end: string | null;
  cancelling: boolean;
  event_at: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * What to tell the database about a subscription event, or null when the
 * subscription is not one Josiah Care started (no Care Circle on it).
 */
export function subscriptionRecord(sub: StripeSubscription, eventCreated: number): SubscriptionRecord | null {
  const family = sub.metadata?.family_id ?? "";
  if (!UUID.test(family)) return null;
  const item = sub.items.data[0];
  const interval = item?.price.recurring?.interval;
  return {
    family,
    customer: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    subscription: sub.id,
    sub_status: sub.status,
    sub_interval: interval === "month" || interval === "year" ? interval : null,
    period_end: item?.current_period_end ? new Date(item.current_period_end * 1000).toISOString() : null,
    cancelling: sub.cancel_at_period_end || sub.cancel_at != null,
    event_at: new Date(eventCreated * 1000).toISOString(),
  };
}

/**
 * When someone subscribes before Plus begins, the first charge waits until
 * the day it begins. Stripe needs a trial to end at least 48 hours away.
 */
export function trialEnd(startsAt: string | null, now = new Date()): number | undefined {
  if (!startsAt) return undefined;
  const start = new Date(startsAt).getTime();
  if (Number.isNaN(start) || start - now.getTime() < 48 * 3600 * 1000) return undefined;
  return Math.floor(start / 1000);
}

/** Paying, or about to: these manage their plan instead of starting a new one. */
export function hasSubscription(plan: Pick<Plan, "status">): boolean {
  return ["active", "trialing", "past_due", "unpaid"].includes(plan.status ?? "");
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" });

/** One plain sentence about the Care Circle's plan. */
export function planSummary(plan: Plan): string {
  if (plan.comped) return "Your Care Circle has Josiah Care Plus, with our thanks.";
  if (hasSubscription(plan)) {
    if (plan.status === "past_due" || plan.status === "unpaid") return "Josiah Care Plus: the last payment did not go through. Please update the card.";
    const price = plan.interval === "year" ? `${PLUS.yearly} a year` : plan.interval === "month" ? `${PLUS.monthly} a month` : null;
    if (plan.status === "trialing" && plan.renews_on) {
      return `Josiah Care Plus${price ? `, ${price}` : ""}. Free until ${day(plan.renews_on)}, then the first payment.`;
    }
    if (plan.cancels && plan.renews_on) return `Josiah Care Plus until ${day(plan.renews_on)}. It will not renew.`;
    if (plan.renews_on) return `Josiah Care Plus${price ? `, ${price}` : ""}. Renews ${day(plan.renews_on)}.`;
    return "Your Care Circle has Josiah Care Plus.";
  }
  if (!plan.enforced) {
    return plan.starts_at
      ? `Everything is free until ${day(new Date(new Date(plan.starts_at).getTime() - 1).toISOString())}. Josiah Care Plus begins ${day(plan.starts_at)}.`
      : "Everything is free for now.";
  }
  return "Josiah Care Free: you and one more person.";
}

/** Whether the Care Circle can invite someone else on its plan. */
export function hasRoom(plan: Plan, waiting: number): boolean {
  return plan.plus || plan.people + waiting < plan.free_people;
}
