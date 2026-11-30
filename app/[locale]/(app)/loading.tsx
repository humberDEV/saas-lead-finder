import { getTranslations } from "next-intl/server";

/** Lets the app shell respond as soon as a navigation starts. */
export default async function AppLoading() {
  const t = await getTranslations("appNav");
  return <div className="px-4 py-8 sm:px-6 lg:px-10" role="status" aria-label={t("loading")}>
    <div className="h-9 w-44 animate-pulse rounded-[12px] bg-surface" />
    <div className="mt-7 h-52 animate-pulse rounded-[28px] bg-surface" />
  </div>;
}
