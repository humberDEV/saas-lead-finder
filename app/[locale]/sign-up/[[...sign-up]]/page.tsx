import { SignUp } from "@clerk/nextjs";
import AuthShell from "@/components/auth/AuthShell";
import { clerkAppearance } from "@/lib/clerk-appearance";

export default async function SignUpPage(props: { params: Promise<{ locale: string }> }) {
  const params = await props.params;
  return (
    <AuthShell>
      <SignUp
        path={`/${params.locale}/sign-up`}
        routing="path"
        signInUrl={`/${params.locale}/sign-in`}
        fallbackRedirectUrl="/start"
        appearance={{ ...clerkAppearance, elements: { ...clerkAppearance.elements, footer: "hidden" } }}
      />
    </AuthShell>
  );
}
