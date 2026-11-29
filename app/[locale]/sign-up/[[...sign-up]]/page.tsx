import { SignUp } from "@clerk/nextjs";
import AuthShell from "@/components/auth/AuthShell";
import { clerkAppearance } from "@/lib/clerk-appearance";

export default function SignUpPage({ params }: { params: { locale: string } }) {
  return (
    <AuthShell mode="sign-up">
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
