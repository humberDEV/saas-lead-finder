import { Body, Container, Head, Html, Link, Preview, Text } from "@react-email/components";

export function QuoteAcceptedEmail({ title, label, href, locale }: { title: string; label: string; href: string; locale: "es" | "en" }) {
  return (
    <Html lang={locale}>
      <Head />
      <Preview>{title}</Preview>
      <Body style={{ fontFamily: "system-ui, sans-serif", padding: "24px" }}>
        <Container style={{ maxWidth: "480px" }}>
          <Text style={{ fontSize: "20px", fontWeight: 500 }}>{title}</Text>
          <Text>{label}</Text>
          <Link href={href}>{locale === "es" ? "Ver presupuesto en Huntly" : "View quote in Huntly"}</Link>
        </Container>
      </Body>
    </Html>
  );
}
