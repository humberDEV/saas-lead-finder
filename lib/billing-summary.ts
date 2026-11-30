export type BillingSummary = {
  amount: number | null;
  currency: string | null;
  interval: "monthly" | "annual";
  renewsAt: string | null;
  cancelAtPeriodEnd: boolean;
  subscribed: boolean;
};
