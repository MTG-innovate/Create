import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { subscriptionRecord, type StripeSubscription } from "@/lib/billing";
import { publicEnv } from "@/lib/env";
import { stripe } from "@/lib/stripe";

// Stripe tells Josiah Care when a Care Circle starts, changes or cancels Plus.
// Each message is signed with STRIPE_WEBHOOK_SECRET and checked before anything
// is read. It runs with no signed-in person: BILLING_SECRET lets the database
// record the subscription (public.record_subscription) and nothing else.

export const dynamic = "force-dynamic";

const EVENTS = new Set(["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"]);

export async function POST(request: NextRequest) {
  const signingSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const billingSecret = process.env.BILLING_SECRET;
  if (!signingSecret || !billingSecret || !process.env.STRIPE_SECRET_KEY) {
    return new Response("Payments are not set up", { status: 503 });
  }

  const body = await request.text();
  let event;
  try {
    event = stripe().webhooks.constructEvent(body, request.headers.get("stripe-signature") ?? "", signingSecret);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }
  if (!EVENTS.has(event.type)) return Response.json({ ignored: event.type });

  const record = subscriptionRecord(event.data.object as unknown as StripeSubscription, event.created);
  if (!record) return Response.json({ ignored: "not a Josiah Care subscription" });

  const db = createClient(publicEnv.supabaseUrl, publicEnv.supabaseKey, { auth: { persistSession: false } });
  const { error } = await db.rpc("record_subscription", { secret: billingSecret, ...record });
  // A failure asks Stripe to send it again later.
  if (error) return new Response("Could not record the subscription", { status: 500 });
  return Response.json({ recorded: record.sub_status });
}
