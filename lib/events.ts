import { supabase } from "./supabase";
import { trackMinilyticsGoal } from "./minilytics";

export type ProductEvent =
  | "user_signed_up"
  | "user_logged_in"
  | "search_completed"
  | "free_limit_reached"
  | "paywall_viewed"
  | "checkout_started"
  | "checkout_completed"
  | "subscription_started"
  | "subscription_cancelled"
  | "plan_changed"
  | "plan_change_payment_failed"
  | "team_invite_created"
  | "team_member_joined"
  | "team_member_removed"
  | "mcp_tool_used"
  | "tokens_reset"
  | "payment_failed"
  | "payment_failed_email_sent"
  | "payment_recovered"
  | "payment_receipt_email_sent"
  | "subscription_cancelled_nonpayment"
  | "dispute_opened"
  | "dispute_closed"
  | "early_fraud_warning"
  | "reactivation_email_sent"
  | "welcome_email_sent"
  | "limit_reached_email_sent"
  | "referral_rewarded"
  | "referral_code_claimed"
  | "google_api_call"
  // CRM + upgrade funnel (Nov 2026 plans)
  | "lead_saved"
  | "lead_cap_reached"
  | "upgrade_prompt_viewed"
  | "upgrade_prompt_clicked"
  | "pro_feature_attempted"
  | "follow_up_set"
  | "activity_logged"
  | "deal_value_set"
  | "template_created"
  | "crm_exported"
  | "call_session_started"
  | "call_session_finished"
  | "weekly_summary_viewed"
  // 7-day card trial
  | "trial_started"
  | "trial_converted"
  | "trial_will_end"
  | "trial_reminder_email_sent"
  | "deal_won"
  | "morning_email_sent"
  | "weekly_email_sent"
  | "quote_created"
  | "quote_sent"
  | "quote_viewed"
  | "quote_accepted"
  | "quote_rejected";

/** Events the browser may send through POST /api/events. */
export const CLIENT_EVENTS: ProductEvent[] = [
  "paywall_viewed",
  "upgrade_prompt_viewed",
  "upgrade_prompt_clicked",
  "pro_feature_attempted",
  "call_session_started",
  "call_session_finished",
  "weekly_summary_viewed",
  "deal_won",
];

export async function trackEvent(
  userId: string,
  event: ProductEvent,
  properties?: Record<string, unknown>
) {
  try {
    await supabase.from("product_events").insert({
      user_id: userId,
      event,
      properties: properties ?? {},
    });
  } catch (err) {
    console.error("[events] Failed to track:", event, err);
  }
  await trackMinilyticsGoal(event, properties);
}
