import { createHmac, timingSafeEqual } from "crypto";

const secret = () => process.env.EMAIL_LINK_SECRET || process.env.CRON_SECRET || process.env.CLERK_SECRET_KEY || "";

/** Signed one-click unsubscribe link for the morning email. */
export function unsubscribeUrl(baseUrl: string, userId: string) {
  const sig = createHmac("sha256", secret()).update(`unsub:${userId}`).digest("hex").slice(0, 32);
  return `${baseUrl}/api/email/unsubscribe?u=${encodeURIComponent(userId)}&s=${sig}`;
}

export function verifyUnsubscribe(userId: string, sig: string) {
  const expected = createHmac("sha256", secret()).update(`unsub:${userId}`).digest("hex").slice(0, 32);
  return sig.length === expected.length && timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}
