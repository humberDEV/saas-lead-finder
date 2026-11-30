import { SignIn } from "@clerk/nextjs";
import AuthShell from "@/components/auth/AuthShell";
import { clerkAppearance } from "@/lib/clerk-appearance";

export default async function SignInPage(props: { params: Promise<{ locale: string }> }) {
  const params = await props.params;
  return (
    <AuthShell>
      <SignIn
        path={`/${params.locale}/sign-in`}
        routing="path"
        signUpUrl={`/${params.locale}/sign-up`}
        fallbackRedirectUrl="/start"
        appearance={{ ...clerkAppearance, elements: { ...clerkAppearance.elements, footer: "hidden" } }}
      />
    </AuthShell>
  );
}
