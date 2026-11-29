import Stripe from "stripe";
import { getStripePriceId, isPlanKey, type BillingInterval } from "./plans";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2026-03-25.dahlia",
});

export function isBillingInterval(value: unknown): value is BillingInterval {
  return value === "monthly" || value === "annual";
}

/** Price ID for a paid plan and interval, or null when the plan or price is not configured. */
export function getPriceFor(planKey: unknown, interval: BillingInterval): string | null {
  return isPlanKey(planKey) && planKey !== "free" ? getStripePriceId(planKey, interval) : null;
}

/** Interval of a Stripe price (`year` → annual). */
export function intervalOfPrice(price: Stripe.Price | null | undefined): BillingInterval {
  return price?.recurring?.interval === "year" ? "annual" : "monthly";
}
