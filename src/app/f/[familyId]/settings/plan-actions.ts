"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { hasSubscription, trialEnd } from "@/lib/billing";
import { getPlan } from "@/lib/plan";
import { getFamily } from "@/lib/session";
import { plusPrices, portalConfiguration, stripe, stripeReady } from "@/lib/stripe";

// Only an owner starts or manages Plus. The card is typed into Stripe's own
// page, never into Josiah Care, and the database learns about the payment
// from Stripe's webhook, not from this page.

async function origin() {
  return process.env.NEXT_PUBLIC_SITE_URL ?? (await headers()).get("origin") ?? "";
}

export async function startPlus(_prev: FormState, form: FormData): Promise<FormState> {
  const familyId = String(form.get("familyId") ?? "");
  const interval = form.get("interval") === "year" ? "year" : "month";
  const { family, user, me } = await getFamily(familyId);
  if (me.role !== "owner") return { error: "Only an owner of this Care Circle can start Josiah Care Plus." };
  if (!stripeReady()) return { error: "Payments are not set up for Josiah Care yet." };
  const plan = await getPlan(family.id);
  if (plan.comped) return { error: "Your Care Circle already has Josiah Care Plus." };
  if (!plan.starts_at) return { error: "Josiah Care Plus is not open yet. Everything is free for now." };
  if (hasSubscription(plan)) return managePlus(_prev, form);

  const site = await origin();
  let url: string | null;
  try {
    const prices = await plusPrices();
    const session = await stripe().checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: prices[interval], quantity: 1 }],
      ...(plan.customer ? { customer: plan.customer } : { customer_email: user.email || undefined }),
      client_reference_id: family.id,
      metadata: { family_id: family.id },
      subscription_data: { metadata: { family_id: family.id }, trial_end: trialEnd(plan.starts_at) },
      allow_promotion_codes: true,
      // Josiah Care sells as itself, not through Stripe's Managed Payments,
      // which is on by default for new Stripe accounts and refuses this product.
      managed_payments: { enabled: false },
      success_url: `${site}/f/${family.id}/settings?plus=thanks#plan`,
      cancel_url: `${site}/f/${family.id}/settings#plan`,
    });
    url = session.url;
  } catch (error) {
    console.error("Stripe checkout", error);
    return { error: "Payments could not open just now. Please try again in a minute." };
  }
  if (!url) return { error: "Payments could not open just now. Please try again in a minute." };
  redirect(url);
}

export async function managePlus(_prev: FormState, form: FormData): Promise<FormState> {
  const familyId = String(form.get("familyId") ?? "");
  const { family, me } = await getFamily(familyId);
  if (me.role !== "owner") return { error: "Only an owner of this Care Circle can change the plan." };
  if (!stripeReady()) return { error: "Payments are not set up for Josiah Care yet." };
  const plan = await getPlan(family.id);
  if (!plan.customer) return { error: "There is no payment on file for this Care Circle." };

  const site = await origin();
  let url: string;
  try {
    const session = await stripe().billingPortal.sessions.create({
      customer: plan.customer,
      configuration: await portalConfiguration(`${site}/privacy`, `${site}/terms`),
      return_url: `${site}/f/${family.id}/settings#plan`,
    });
    url = session.url;
  } catch (error) {
    console.error("Stripe portal", error);
    return { error: "Your plan could not open just now. Please try again in a minute." };
  }
  redirect(url);
}
