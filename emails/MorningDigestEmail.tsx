import { Body, Button, Container, Head, Html, Link, Preview, Section, Text } from "@react-email/components";
import * as React from "react";

export type DigestItem = { name: string; detail: string; overdue?: boolean };

interface MorningDigestEmailProps {
  kind: "daily" | "weekly";
  name?: string | null;
  due: DigestItem[];
  dueCount: number;
  fresh: DigestItem[];
  freshCount: number;
  streak: number;
  weekNew?: number;
  weekWon?: number;
  openUrl: string;
  pricingUrl: string;
  unsubscribeUrl: string;
}

/**
 * The morning list: who to call today. Written like a person would:
 * short, concrete, one button. Weekly variant for Go on Mondays.
 */
export function MorningDigestEmail(props: MorningDigestEmailProps) {
  const { kind, name, due, dueCount, fresh, freshCount, streak, weekNew = 0, weekWon = 0, openUrl, pricingUrl, unsubscribeUrl } = props;
  const firstName = name?.split(" ")[0] ?? null;
  const total = dueCount + freshCount;
  const preview = kind === "daily"
    ? dueCount > 0 ? `Hoy tienes ${dueCount} ${dueCount === 1 ? "seguimiento" : "seguimientos"} y ${freshCount} por estrenar.` : `${freshCount} negocios esperan tu primera llamada.`
    : `Tu semana: ${weekNew} nuevos, ${weekWon} cerrados.`;

  return (
    <Html lang="es">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Text style={text}>{firstName ? `Buenos días, ${firstName}.` : "Buenos días."}</Text>
          {kind === "daily" ? (
            <Text style={text}>
              {dueCount > 0
                ? `Hoy toca volver a llamar a ${dueCount} ${dueCount === 1 ? "negocio" : "negocios"}`
                : "Hoy no tienes seguimientos pendientes"}
              {freshCount > 0 ? ` y tienes ${freshCount} sin estrenar.` : "."}
              {streak > 1 ? ` Llevas ${streak} días seguidos: no la cortes hoy.` : ""}
            </Text>
          ) : (
            <Text style={text}>
              La semana pasada guardaste {weekNew} {weekNew === 1 ? "negocio" : "negocios"} y cerraste {weekWon}. Esta semana tienes {total} por llamar.
            </Text>
          )}

          {due.length > 0 && (
            <Section style={card}>
              <Text style={label}>Volver a llamar</Text>
              {due.map((item) => (
                <Text key={item.name} style={row}>
                  <span style={rowName}>{item.name}</span>
                  <span style={item.overdue ? rowWarn : rowMeta}> · {item.detail}</span>
                </Text>
              ))}
              {dueCount > due.length && <Text style={more}>y {dueCount - due.length} más</Text>}
            </Section>
          )}

          {fresh.length > 0 && (
            <Section style={card}>
              <Text style={label}>Por estrenar</Text>
              {fresh.map((item) => (
                <Text key={item.name} style={row}>
                  <span style={rowName}>{item.name}</span>
                  <span style={rowMeta}> · {item.detail}</span>
                </Text>
              ))}
              {freshCount > fresh.length && <Text style={more}>y {freshCount - fresh.length} más</Text>}
            </Section>
          )}

          <Button href={openUrl} style={button}>Abrir mi lista y llamar</Button>

          {kind === "weekly" && (
            <Text style={small}>
              Con Pro esta lista te llega cada mañana, con tus seguimientos del día.{" "}
              <Link href={pricingUrl} style={link}>Ver Pro</Link>
            </Text>
          )}

          <Text style={footer}>
            Te escribimos porque usas Huntly.{" "}
            <Link href={unsubscribeUrl} style={footerLink}>No quiero recibir este email</Link>
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const main: React.CSSProperties = { backgroundColor: "#f6f5f9", fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif", padding: "32px 0" };
const container: React.CSSProperties = { backgroundColor: "#ffffff", borderRadius: "20px", maxWidth: "520px", margin: "0 auto", padding: "32px 28px" };
const text: React.CSSProperties = { color: "#161321", fontSize: "16px", lineHeight: "1.6", margin: "0 0 14px" };
const card: React.CSSProperties = { backgroundColor: "#f6f5f9", borderRadius: "16px", padding: "14px 18px", margin: "16px 0" };
const label: React.CSSProperties = { color: "#585368", fontSize: "13px", margin: "0 0 6px" };
const row: React.CSSProperties = { fontSize: "15px", lineHeight: "1.5", margin: "4px 0" };
const rowName: React.CSSProperties = { color: "#161321" };
const rowMeta: React.CSSProperties = { color: "#757087" };
const rowWarn: React.CSSProperties = { color: "#a16207" };
const more: React.CSSProperties = { color: "#757087", fontSize: "13px", margin: "6px 0 0" };
const button: React.CSSProperties = { backgroundColor: "#5b36e6", borderRadius: "999px", color: "#ffffff", display: "inline-block", fontSize: "15px", fontWeight: 500, padding: "13px 24px", textDecoration: "none", marginTop: "8px" };
const small: React.CSSProperties = { color: "#585368", fontSize: "14px", lineHeight: "1.5", margin: "20px 0 0" };
const link: React.CSSProperties = { color: "#5b36e6" };
const footer: React.CSSProperties = { color: "#9a96a8", fontSize: "12px", lineHeight: "1.5", margin: "28px 0 0" };
const footerLink: React.CSSProperties = { color: "#9a96a8", textDecoration: "underline" };
