import "server-only";
import Stripe from "stripe";
import { PLUS } from "@/lib/billing";

// Stripe is called only from the server, with STRIPE_SECRET_KEY from the
// server's environment. Card details never touch Josiah Care: families type
// them into Stripe's own checkout page.

let client: Stripe | null = null;

export function stripeReady(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set.");
  client ??= new Stripe(key, { appInfo: { name: "Josiah Care" } });
  return client;
}

export type PlusPrices = { month: string; year: string };
let prices: PlusPrices | null = null;

/**
 * The monthly and yearly prices of the product named "Josiah Care Plus", found
 * by name so the same code works in the sandbox and the live account.
 */
export async function plusPrices(): Promise<PlusPrices> {
  if (prices) return prices;
  const s = stripe();
  const products = await s.products.list({ active: true, limit: 100 });
  const product = products.data.find((p) => p.name.trim().toLowerCase() === PLUS.name.toLowerCase());
  if (!product) throw new Error(`No active Stripe product named "${PLUS.name}".`);
  const list = await s.prices.list({ product: product.id, active: true, type: "recurring", limit: 20 });
  const pick = (interval: "month" | "year") => {
    const found = list.data.filter((p) => p.recurring?.interval === interval && p.recurring.interval_count === 1);
    // The product's default price wins when there is more than one.
    return (found.find((p) => p.id === product.default_price) ?? found[0])?.id;
  };
  const month = pick("month");
  const year = pick("year");
  if (!month || !year) throw new Error(`"${PLUS.name}" needs an active monthly and an active yearly price.`);
  prices = { month, year };
  return prices;
}

let portal: string | null = null;

/**
 * The page where an owner updates their card, switches between monthly and
 * yearly, or cancels. Josiah Care makes it once in each Stripe account, so no
 * one has to set it up by hand.
 */
export async function portalConfiguration(privacyUrl: string, termsUrl: string): Promise<string> {
  if (portal) return portal;
  const s = stripe();
  const { month, year } = await plusPrices();
  const product = (await s.prices.retrieve(month)).product;
  // The prices it offers are written on it, so a change of price in Stripe
  // updates the page instead of leaving families on the old ones.
  const metadata = { app: "josiah-care", prices: `${month},${year}` };
  const settings = {
    metadata,
    business_profile: { headline: "Manage your Josiah Care Plus plan", privacy_policy_url: privacyUrl, terms_of_service_url: termsUrl },
    features: {
      payment_method_update: { enabled: true },
      invoice_history: { enabled: true },
      customer_update: { enabled: true, allowed_updates: ["email" as const, "address" as const] },
      subscription_cancel: {
        enabled: true,
        mode: "at_period_end" as const,
        cancellation_reason: {
          enabled: true,
          options: ["too_expensive" as const, "missing_features" as const, "switched_service" as const, "unused" as const, "other" as const],
        },
      },
      subscription_update: {
        enabled: true,
        default_allowed_updates: ["price" as const],
        proration_behavior: "create_prorations" as const,
        products: [{ product: typeof product === "string" ? product : product.id, prices: [month, year] }],
      },
    },
  };
  const existing = await s.billingPortal.configurations.list({ active: true, limit: 100 });
  const ours = existing.data.find((c) => c.metadata?.app === "josiah-care");
  if (ours && ours.metadata?.prices === metadata.prices) return (portal = ours.id);
  if (ours) return (portal = (await s.billingPortal.configurations.update(ours.id, settings)).id);
  return (portal = (await s.billingPortal.configurations.create(settings)).id);
}
