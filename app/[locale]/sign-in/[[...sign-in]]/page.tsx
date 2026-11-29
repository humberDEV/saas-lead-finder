import { SignIn } from "@clerk/nextjs";
import AuthShell from "@/components/auth/AuthShell";
import { clerkAppearance } from "@/lib/clerk-appearance";

export default function SignInPage({ params }: { params: { locale: string } }) {
  return (
    <AuthShell mode="sign-in">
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
