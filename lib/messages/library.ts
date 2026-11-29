import { NICHES, detectNiche, type Niche } from "./niches";

/**
 * Opening messages and call scripts, written by hand. Honest: you say who you are
 * and why you write, never pretend to be a customer. Short, concrete (their
 * reviews, their city, what their customers want to do), one question at the end.
 *
 * Spain uses vosotros and "web"; Latin America uses ustedes and "página web".
 * Variants are picked from the business name, so the same lead always gets the
 * same message and two leads rarely get the same one.
 */

export type Tone = "cercano" | "profesional" | "directo";
export type Voice = "es" | "latam";
export type Offer = { kind: "web" | "custom"; text?: string | null };

export type MessagePrefs = { tone: Tone; offer: Offer; sender?: string | null };

export type LeadLike = {
  name: string;
  address?: string | null;
  phone?: string | null;
  rating?: number | null;
  reviewCount?: number | null;
  hasWebsite?: boolean | null;
  niche?: string | null;
};

export const DEFAULT_PREFS: MessagePrefs = { tone: "cercano", offer: { kind: "web" } };
export const TONES: Tone[] = ["cercano", "profesional", "directo"];

type Ctx = {
  lang: "es" | "en";
  voice: Voice;
  tone: Tone;
  biz: string;
  city: string;
  reviews: number;
  rating: string;
  hasWebsite: boolean;
  niche: Niche;
  sender: string | null;
  offer: Offer;
  seed: number;
};

/** Short business name: before a dash, without S.L. and friends. */
export function businessLabel(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  const primary = (cleaned.split(/\s*[-–|·]\s*/)[0] ?? cleaned).trim();
  const stripped = primary.replace(/\s+(S\.?\s*L\.?(U\.?)?|S\.?\s*A\.?(\s*S\.?)?|S\.?\s*C\.?|LLC|Inc\.?|Ltd\.?)$/i, "").trim();
  const words = stripped.split(/\s+/);
  const short = words.length > 5 ? words.slice(0, 4).join(" ") : stripped;
  return short.length > 42 ? short.slice(0, 40).trim() : short || cleaned;
}

const COUNTRY = /^(España|Spain|México|Mexico|Colombia|Argentina|Chile|Perú|Peru|Ecuador|Uruguay|Venezuela|Guatemala|Bolivia|Paraguay|Costa Rica|Panamá|Honduras|El Salvador|Nicaragua|Rep[uú]blica Dominicana|Puerto Rico|USA|United States|Estados Unidos)$/i;

/** City from a Places address: drops country, postcodes, street and state abbreviations. */
function cityOf(address?: string | null): string {
  if (!address) return "";
  const parts = address.split(",").map((p) => p.replace(/\b\d{4,6}\b/g, "").replace(/^C\.?P\.?\s*/i, "").trim()).filter(Boolean);
  while (parts.length > 1 && COUNTRY.test(parts[parts.length - 1])) parts.pop();
  for (let i = parts.length - 1; i >= 1; i--) {
    const part = parts[i];
    const abbreviation = /\./.test(part) || part.length <= 3;
    const street = /\d/.test(part) || /^(calle|c\/|av|avenida|cra|carrera|cl|plaza|paseo|camino|blvd|bulevar)\b/i.test(part);
    if (!abbreviation && !street) return part;
  }
  return parts.length === 1 && !/\d/.test(parts[0]) ? parts[0] : "";
}

/** Spain if the phone or the address says so; Latin America otherwise. */
export function voiceFor(lead: Pick<LeadLike, "phone" | "address">): Voice {
  const phone = (lead.phone ?? "").replace(/\s/g, "");
  if (phone.startsWith("+34") || phone.startsWith("0034")) return "es";
  if (/\b(España|Spain)\b/i.test(lead.address ?? "")) return "es";
  if (phone.startsWith("+")) return "latam";
  return /\b(México|Mexico|Colombia|Argentina|Chile|Perú|Peru|Ecuador|Uruguay|Venezuela|Guatemala|Bolivia|Paraguay|Costa Rica|Panamá|Rep[uú]blica Dominicana)\b/i.test(lead.address ?? "") ? "latam" : "es";
}

function hash(text: string): number {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h;
}

function context(lead: LeadLike, prefs: MessagePrefs, lang: "es" | "en"): Ctx {
  const voice = voiceFor(lead);
  const rating = lead.rating ? (lang === "en" ? lead.rating.toFixed(1) : lead.rating.toFixed(1).replace(".", ",")) : "";
  return {
    lang,
    voice,
    tone: prefs.tone,
    biz: businessLabel(lead.name),
    city: cityOf(lead.address),
    reviews: lead.reviewCount ?? 0,
    rating,
    hasWebsite: Boolean(lead.hasWebsite),
    niche: NICHES[detectNiche(lead.niche, lead.name)],
    sender: prefs.sender?.trim() || null,
    offer: prefs.offer.kind === "custom" && prefs.offer.text?.trim() ? prefs.offer : { kind: "web" },
    seed: hash(lead.name),
  };
}

const pick = <T,>(c: Ctx, options: T[], salt = 0): T => options[(c.seed + salt) % options.length];
const w = (c: Ctx, words: { es: string; latam: string }) => words[c.voice];
const es = (c: Ctx, spain: string, latam: string) => (c.voice === "es" ? spain : latam);
const inCity = (c: Ctx) => (c.city ? ` en ${c.city}` : "");
const deCity = (c: Ctx) => (c.city ? ` de ${c.city}` : " de la zona");

/** "Os he visto en Google Maps con 132 reseñas y un 4,7" (or without numbers when there are few). */
function seenOnMaps(c: Ctx, formal = false): string {
  const strong = c.reviews >= 10 && c.rating && Number(c.rating.replace(",", ".")) >= 4;
  if (strong) {
    return formal
      ? es(c, `He visto vuestra ficha de Google: ${c.reviews} reseñas y un ${c.rating} de media`, `Vi su ficha de Google: ${c.reviews} reseñas y ${c.rating} de calificación`)
      : es(c, `Os he visto en Google Maps con ${c.reviews} reseñas y un ${c.rating}`, `Los vi en Google Maps con ${c.reviews} reseñas y ${c.rating} de calificación`);
  }
  return formal
    ? es(c, "He visto vuestra ficha de Google", "Vi su ficha de Google")
    : es(c, "Os he encontrado en Google Maps", "Los encontré en Google Maps");
}

function strongReviews(c: Ctx) {
  return c.reviews >= 10 && Boolean(c.rating) && Number(c.rating.replace(",", ".")) >= 4;
}

function iAm(c: Ctx, formal = false): string {
  if (!c.sender) return formal ? "" : "";
  return formal ? `Me llamo ${c.sender}. ` : `Soy ${c.sender}. `;
}

/** "Hago webs para barberías de Madrid" / "Me dedico a gestionar redes…" */
function whatIDo(c: Ctx): string {
  if (c.offer.kind === "custom") return `Me dedico a ${c.offer.text!.trim().replace(/\.$/, "")}.`;
  return es(c, `Hago webs para ${w(c, c.niche.plural)}${deCity(c)}.`, `Hago páginas web para ${w(c, c.niche.plural)}${deCity(c)}.`);
}

function noWebHook(c: Ctx): string {
  if (c.offer.kind === "custom") return "";
  return c.hasWebsite
    ? es(c, "He visto que ya tenéis web. ", "Vi que ya tienen página web. ")
    : es(c, `No he encontrado vuestra web, y es una pena: mucha gente quiere ${w(c, c.niche.action)} desde el móvil. `, `No encontré su página web, y es una lástima: mucha gente quiere ${w(c, c.niche.action)} desde el celular. `);
}

// ─── WhatsApp: first message ────────────────────────────────────────────────

function firstMessageEs(c: Ctx): string {
  const custom = c.offer.kind === "custom";
  if (c.tone === "directo") {
    if (custom) return `${es(c, "Hola", "Hola, buen día")}, ${c.sender ? `soy ${c.sender}. ` : ""}${whatIDo(c)} ${seenOnMaps(c)}. ${es(c, "¿Os cuento en dos minutos cómo os podría ayudar?", "¿Les cuento en dos minutos cómo los podría ayudar?")}`;
    if (c.hasWebsite) return `${es(c, "Hola", "Hola, buen día")}, ${c.sender ? `soy ${c.sender}. ` : ""}${whatIDo(c)} ${es(c, "He visto vuestra web y creo que se le puede sacar más partido. ¿Os enseño cómo?", "Vi su página web y creo que se le puede sacar más provecho. ¿Les muestro cómo?")}`;
    return pick(c, [
      `${es(c, "Hola", "Hola, buen día")}, ${c.sender ? `soy ${c.sender}. ` : ""}${whatIDo(c)} ${es(c, `Tenéis ${c.reviews || "buenas"} reseñas en Google pero no tenéis web.`, `Tienen ${c.reviews || "buenas"} reseñas en Google pero no tienen página web.`)} ${es(c, "¿Os enseño cómo quedaría la vuestra?", "¿Les muestro cómo quedaría la suya?")}`,
      `${es(c, "Hola", "Hola, buen día")}. ${whatIDo(c)} ${es(c, `He visto ${c.biz} en Google y no tiene web. ¿Os interesa que os pase un ejemplo con precio?`, `Vi ${c.biz} en Google y no tiene página web. ¿Les interesa que les mande un ejemplo con precio?`)}`,
    ]);
  }

  if (c.tone === "profesional") {
    const greet = es(c, "Buenos días.", "Buen día.");
    if (custom) return `${greet} ${iAm(c, true)}${whatIDo(c)} ${seenOnMaps(c, true)} y creo que podría ${es(c, "aportaros", "aportarles")} algo concreto. ${es(c, "Si os parece, os lo explico en una llamada breve o por aquí.", "Si les parece, se lo explico en una llamada breve o por aquí.")}`;
    if (c.hasWebsite) return `${greet} ${iAm(c, true)}${whatIDo(c)} ${es(c, "He revisado vuestra web y veo varias mejoras sencillas para que os lleguen más contactos desde Google.", "Revisé su página web y veo varias mejoras sencillas para que les lleguen más contactos desde Google.")} ${es(c, "¿Os envío un breve resumen sin compromiso?", "¿Les envío un breve resumen sin compromiso?")}`;
    return pick(c, [
      `${greet} ${iAm(c, true)}${whatIDo(c)} ${seenOnMaps(c, true)}, pero no ${es(c, "tenéis web enlazada", "tienen página web enlazada")}. ${es(c, `Con una web sencilla vuestros clientes podrían ${w(c, c.niche.action)}, y apareceríais mejor cuando alguien busca «${w(c, c.niche.search)}${inCity(c)}».`, `Con una página web sencilla sus clientes podrían ${w(c, c.niche.action)}, y aparecerían mejor cuando alguien busca «${w(c, c.niche.search)}${inCity(c)}».`)} ${es(c, "Si os interesa, os preparo una propuesta sin compromiso.", "Si les interesa, les preparo una propuesta sin compromiso.")}`,
      `${greet} ${iAm(c, true)}${whatIDo(c)} ${es(c, `Me ha llamado la atención ${c.biz}: ${c.reviews >= 10 ? "muy buenas reseñas" : "una buena ficha en Google"}, pero sin web propia.`, `Me llamó la atención ${c.biz}: ${c.reviews >= 10 ? "muy buenas reseñas" : "una buena ficha en Google"}, pero sin página web propia.`)} ${es(c, "¿Os puedo enviar un ejemplo de lo que haría para vosotros?", "¿Les puedo enviar un ejemplo de lo que haría para ustedes?")}`,
    ]);
  }

  // cercano
  const hi = pick(c, [es(c, "Hola, ¿qué tal?", "Hola, ¿cómo están?"), es(c, "Hola, buenas.", "Hola, buen día.")], 1);
  if (custom) return `${hi} ${iAm(c)}${seenOnMaps(c)}${strongReviews(c) ? `, se nota que ${w(c, c.niche.proof)}` : ""}. ${whatIDo(c)} ${es(c, "¿Os puedo contar en dos minutos cómo os podría ayudar?", "¿Les puedo contar en dos minutos cómo los podría ayudar?")}`;
  if (c.hasWebsite) return `${hi} ${iAm(c)}${noWebHook(c)}${whatIDo(c)} ${es(c, "Si algún día queréis renovarla o que os traiga más reservas, me decís y os enseño ideas.", "Si algún día quieren renovarla o que les traiga más clientes, me dicen y les muestro ideas.")}`;
  return pick(c, [
    `${hi} ${iAm(c)}${seenOnMaps(c)}${strongReviews(c) ? `, se nota que ${w(c, c.niche.proof)}` : ""}. ${noWebHook(c)}${whatIDo(c)} ${es(c, "¿Os enseño un ejemplo?", "¿Les muestro un ejemplo?")}`,
    `${hi} ${iAm(c)}${whatIDo(c)} ${es(c, `Buscando ${w(c, c.niche.plural)}${inCity(c)} me ha salido ${c.biz}`, `Buscando ${w(c, c.niche.plural)}${inCity(c)} me salió ${c.biz}`)}${c.reviews >= 10 ? ` con ${c.reviews} reseñas` : ""}, pero sin web. ${es(c, "¿Lo habéis pensado alguna vez? Os puedo enseñar cómo quedaría.", "¿Lo han pensado alguna vez? Les puedo mostrar cómo quedaría.")}`,
  ]);
}

// ─── WhatsApp: follow-up after no answer ────────────────────────────────────

function followUpEs(c: Ctx): string {
  const topic = c.offer.kind === "custom" ? es(c, "lo que os comenté", "lo que les comenté") : es(c, `la web de ${c.biz}`, `la página web de ${c.biz}`);
  if (c.tone === "directo") return es(c, `Hola, ¿pudisteis ver mi mensaje sobre ${topic}? ¿Os mando el ejemplo o lo dejamos?`, `Hola, ¿pudieron ver mi mensaje sobre ${topic}? ¿Les mando el ejemplo o lo dejamos?`);
  if (c.tone === "profesional") return es(c, `Buenos días. Os escribí hace unos días sobre ${topic}. Si os encaja, os envío un ejemplo de lo que haría para vosotros; si no, no os molesto más.`, `Buen día. Les escribí hace unos días sobre ${topic}. Si les interesa, les envío un ejemplo de lo que haría para ustedes; si no, no los molesto más.`);
  return pick(c, [
    es(c, `Hola de nuevo. Os escribí hace unos días por ${topic}. Si ahora no es buen momento, sin problema: me lo decís y no insisto.`, `Hola de nuevo. Les escribí hace unos días por ${topic}. Si ahora no es buen momento, no hay problema: me dicen y no insisto.`),
    es(c, `Hola, ¿qué tal? Retomo lo de ${topic}. Os puedo mandar un ejemplo para que lo veáis con calma, ¿os viene bien?`, `Hola, ¿cómo están? Retomo lo de ${topic}. Les puedo mandar un ejemplo para que lo vean con calma, ¿les parece?`),
  ], 2);
}

// ─── Call opener (first 15 seconds) ─────────────────────────────────────────

function openerEs(c: Ctx): string {
  const ask = `¿hablo con ${c.biz}?`;
  const web = c.offer.kind === "web";
  const reviewsBit = strongReviews(c) ? es(c, ` con ${c.reviews} reseñas y un ${c.rating}`, ` con ${c.reviews} reseñas y ${c.rating} de calificación`) : "";
  const situation = !web ? "" : c.hasWebsite
    ? es(c, " He visto vuestra web y creo que se le puede sacar más partido.", " Vi su página web y creo que se le puede sacar más provecho.")
    : es(c, " y no tenéis web.", " y no tienen página web.");
  if (c.tone === "directo") {
    return `${es(c, "Hola,", "Hola, buen día,")} ${ask} ${c.sender ? `Soy ${c.sender}. ` : ""}${whatIDo(c)}${web && !c.hasWebsite ? es(c, " He visto que no tenéis web.", " Vi que no tienen página web.") : web ? situation : ""} ${es(c, "¿Os cuento en un minuto cómo funciona?", "¿Les cuento en un minuto cómo funciona?")}`;
  }
  if (c.tone === "profesional") {
    const seen = es(c, `he visto su ficha de Google${reviewsBit}`, `vi su ficha de Google${reviewsBit}`);
    const tail = !web ? "." : c.hasWebsite ? `. ${es(c, "He revisado su web y veo margen de mejora.", "Revisé su página web y veo margen de mejora.")}` : es(c, " y no tienen web.", " y no tienen página web.");
    return `${es(c, "Buenos días,", "Buen día,")} ${ask} ${c.sender ? `Mi nombre es ${c.sender}. ` : ""}Le llamo porque ${seen}${tail} ${whatIDo(c)} ¿Tiene un minuto para que le cuente cómo trabajo?`;
  }
  const seen = es(c, `os he visto en Google Maps${reviewsBit}`, `los vi en Google Maps${reviewsBit}`);
  const tail = !web ? "." : c.hasWebsite ? `.${situation}` : situation;
  const me = c.sender ? es(c, `Soy ${c.sender}. `, `Soy ${c.sender}, ¿cómo le va? `) : es(c, "", "¿Cómo le va? ");
  return `Hola, ${ask} ${me}${es(c, "Te llamo un minuto, no te quiero robar mucho tiempo:", "Le llamo un minuto nada más:")} ${seen}${tail} ${whatIDo(c)} ${c.hasWebsite && web ? es(c, "¿Te cuento cómo?", "¿Le cuento cómo?") : es(c, "¿Lo habéis pensado alguna vez?", "¿Lo han pensado alguna vez?")}`;
}

// ─── English (simple, one voice) ────────────────────────────────────────────

function firstMessageEn(c: Ctx): string {
  const me = c.sender ? `I'm ${c.sender}. ` : "";
  const what = c.offer.kind === "custom" ? `I ${c.offer.text!.trim().replace(/\.$/, "")}.` : `I build websites for local businesses${c.city ? ` in ${c.city}` : ""}.`;
  const proof = c.reviews >= 10 ? `Found you on Google Maps with ${c.reviews} reviews and a ${c.rating}` : "Found you on Google Maps";
  if (c.tone === "directo") return `Hi, ${me}${what} ${c.hasWebsite || c.offer.kind === "custom" ? "Can I show you how I could help?" : "You have great reviews but no website. Want to see what yours could look like?"}`;
  if (c.tone === "profesional") return `Good morning. ${me}${what} ${proof}${c.offer.kind === "web" && !c.hasWebsite ? " and noticed there's no website linked" : ""}. If it's of interest, I can send you a short proposal, no commitment.`;
  return `Hi there! ${me}${proof}, people clearly like you. ${c.offer.kind === "web" && !c.hasWebsite ? "I couldn't find your website though. " : ""}${what} Want me to show you an example?`;
}
function followUpEn(c: Ctx): string {
  return c.tone === "directo" ? "Hi, did you see my message? Should I send the example or leave it?" : "Hi again. I wrote a few days ago about a website for your business. If now isn't a good time, no problem, just let me know.";
}
function openerEn(c: Ctx): string {
  return `Hi, is this ${c.biz}? ${c.sender ? `I'm ${c.sender}. ` : ""}I'll be quick: ${c.offer.kind === "custom" ? c.offer.text : "I build websites for local businesses and noticed you don't have one"}. Do you have a minute?`;
}

export type Messages = { whatsappFirst: string; whatsappFollowUp: string; callOpener: string };

export function buildMessages(lead: LeadLike, prefs: MessagePrefs = DEFAULT_PREFS, lang: "es" | "en" = "es"): Messages {
  const c = context(lead, prefs, lang);
  const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/\s([.,?])/g, "$1").trim();
  if (lang === "en") return { whatsappFirst: tidy(firstMessageEn(c)), whatsappFollowUp: tidy(followUpEn(c)), callOpener: tidy(openerEn(c)) };
  return { whatsappFirst: tidy(firstMessageEs(c)), whatsappFollowUp: tidy(followUpEs(c)), callOpener: tidy(openerEs(c)) };
}

// ─── Call script ────────────────────────────────────────────────────────────

export type CallScript = {
  opener: string;
  questions: string[];
  objections: { says: string; answer: string }[];
  close: string;
};

export function buildCallScript(lead: LeadLike, prefs: MessagePrefs = DEFAULT_PREFS, lang: "es" | "en" = "es"): CallScript {
  const c = context(lead, prefs, lang);
  const opener = buildMessages(lead, prefs, lang).callOpener;
  if (lang === "en") {
    return {
      opener,
      questions: ["How do new customers find you today?", "Do people ask you a lot about prices or hours by phone?"],
      objections: [
        { says: "I already have Instagram", answer: "That's great, keep it. But people searching on Google don't always use Instagram. A website shows up when someone looks for what you do nearby. They help each other." },
        { says: "I don't have the budget", answer: "Fair enough. That's why I start simple, at a fixed price. If it brings you one new customer a month it pays for itself. Can I show you what's included?" },
        { says: "Send it by WhatsApp", answer: "Sure, I'll send it now to this number. Can I call you on Thursday to hear what you think?" },
        { says: "I'm busy right now", answer: "No problem. When is better, tomorrow morning or afternoon?" },
      ],
      close: "Here's what I suggest: I put together an example with your name and photos and show it to you this week. If you like it, we talk; if not, no commitment.",
    };
  }
  const site = es(c, "Una web", "Una página web");
  const custom = c.offer.kind === "custom";
  return {
    opener,
    questions: [
      w(c, c.niche.question),
      es(c, "¿Cómo os llegan ahora los clientes nuevos, por recomendación, Instagram, Google…?", "¿Cómo les llegan ahora los clientes nuevos, por recomendación, Instagram, Google…?"),
      es(c, "¿Os preguntan mucho por precios u horarios por teléfono o WhatsApp?", "¿Les preguntan mucho por precios u horarios por teléfono o WhatsApp?"),
    ],
    objections: [
      {
        says: es(c, "«Ya tengo Instagram / Facebook»", "«Ya tengo Instagram / Facebook»"),
        answer: custom
          ? es(c, "Genial, y no hay que dejarlo. Lo que yo hago suma a eso, no lo sustituye. ¿Te cuento cómo encaja con lo que ya tenéis?", "Excelente, y no hay que dejarlo. Lo que yo hago suma a eso, no lo reemplaza. ¿Le cuento cómo encaja con lo que ya tienen?")
          : es(c, `Genial, y no hay que dejarlo. Pero quien os busca en Google no siempre mira Instagram. ${site} aparece cuando alguien escribe «${w(c, c.niche.search)}${inCity(c)}». Las dos cosas se ayudan.`, `Excelente, y no hay que dejarlo. Pero quien los busca en Google no siempre mira Instagram. ${site} aparece cuando alguien escribe «${w(c, c.niche.search)}${inCity(c)}». Las dos cosas se ayudan.`),
      },
      {
        says: es(c, "«No tengo presupuesto / es caro»", "«No tengo presupuesto / está caro»"),
        answer: es(c, "Lo entiendo. Por eso empiezo por algo sencillo y con precio cerrado, sin sorpresas. Si con un cliente nuevo al mes ya se paga, ¿te enseño qué incluye y decides?", "Lo entiendo. Por eso empiezo por algo sencillo y con precio cerrado, sin sorpresas. Si con un cliente nuevo al mes ya se paga, ¿le muestro qué incluye y decide?"),
      },
      {
        says: es(c, "«Ya tengo clientes, no me hace falta»", "«Ya tengo clientes, no me hace falta»"),
        answer: custom
          ? es(c, "Se nota por las reseñas. No es solo para tener más, también para ahorraros tiempo. ¿Qué es lo que más tiempo os quita en el día a día?", "Se nota por las reseñas. No es solo para tener más, también para ahorrarles tiempo. ¿Qué es lo que más tiempo les quita en el día a día?")
          : es(c, `Se nota por las reseñas. La web no es solo para tener más; también os ahorra llamadas, porque la gente puede ${w(c, c.niche.action)} sin coger el teléfono.`, `Se nota por las reseñas. La página no es solo para tener más; también les ahorra llamadas, porque la gente puede ${w(c, c.niche.action)} sin llamar.`),
      },
      {
        says: es(c, "«Mándamelo por WhatsApp»", "«Mándamelo por WhatsApp»"),
        answer: es(c, "Claro, ahora te lo mando a este número. ¿Te llamo el jueves y me dices qué te ha parecido?", "Claro, ahora se lo mando a este número. ¿Le llamo el jueves y me dice qué le pareció?"),
      },
      {
        says: es(c, "«Ahora no puedo»", "«Ahora no puedo»"),
        answer: es(c, "Sin problema. ¿Cuándo te viene mejor, mañana por la mañana o por la tarde?", "No hay problema. ¿Cuándo le queda mejor, mañana en la mañana o en la tarde?"),
      },
      {
        says: es(c, "«Ya me lo hace un conocido»", "«Ya me lo hace un conocido»"),
        answer: es(c, "Perfecto, eso es lo más cómodo. Si en algún momento queréis una segunda opinión, os dejo mi número y os paso ideas sin compromiso.", "Perfecto, eso es lo más cómodo. Si en algún momento quieren una segunda opinión, les dejo mi número y les paso ideas sin compromiso."),
      },
    ],
    close: custom
      ? es(c, "Te propongo esto: te preparo una propuesta concreta para vosotros y te la enseño esta semana. Si te encaja, seguimos; si no, sin compromiso.", "Le propongo esto: le preparo una propuesta concreta para ustedes y se la muestro esta semana. Si le encaja, seguimos; si no, sin compromiso.")
      : es(c, `Te propongo esto: preparo un ejemplo de web con vuestro nombre y fotos y te lo enseño esta semana. Si te gusta, hablamos de precio; si no, sin compromiso.`, `Le propongo esto: preparo un ejemplo de página web con su nombre y fotos y se lo muestro esta semana. Si le gusta, hablamos de precio; si no, sin compromiso.`),
  };
}

/** Short share message using the same tones as the rest of outreach. */
export function buildQuoteWhatsApp(link: string, tone: Tone, lang: "es" | "en") {
  const messages = {
    en: {
      cercano: `Hi! Here’s the quote we talked about: ${link}\nLet me know if you have any questions.`,
      profesional: `I’m sharing the quote for your review: ${link}\nI’m happy to answer any questions.`,
      directo: `Here’s the quote: ${link}`,
    },
    es: {
      cercano: `¡Hola! Te paso el presupuesto que comentamos: ${link}\nSi tienes alguna duda, dime.`,
      profesional: `Te envío el presupuesto para que lo puedas revisar: ${link}\nQuedo pendiente si tienes dudas.`,
      directo: `Te paso el presupuesto: ${link}`,
    },
  };
  return messages[lang][tone];
}
