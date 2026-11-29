/**
 * What each kind of business cares about, in the words its owner uses.
 * `plural` and `search` are how people look for them; `action` is what their
 * customers want to do without calling; `question` opens a real conversation.
 * Spain (es) and Latin America (latam) differ in a few words ("cita"/"turno"…).
 */

export type NicheKey =
  | "barber" | "hair" | "beauty" | "dental" | "physio" | "clinic" | "restaurant" | "cafe"
  | "garage" | "trades" | "gym" | "realestate" | "legal" | "shop" | "vet" | "academy"
  | "photo" | "cleaning" | "generic";

type Words = { es: string; latam: string };
const same = (v: string): Words => ({ es: v, latam: v });

export type Niche = {
  plural: Words;          // "barberías"
  search: Words;          // what people type: "barbería"
  action: Words;          // what customers want to do online
  question: Words;        // a discovery question for the call
  proof: Words;           // what good reviews say about them
};

export const NICHES: Record<NicheKey, Niche> = {
  barber: {
    plural: same("barberías"),
    search: same("barbería"),
    action: { es: "ver precios y pedir cita", latam: "ver precios y reservar turno" },
    question: { es: "¿Trabajáis con cita o por orden de llegada?", latam: "¿Trabajan con turno o por orden de llegada?" },
    proof: { es: "la gente sale contenta", latam: "la gente sale contenta" },
  },
  hair: {
    plural: same("peluquerías"),
    search: same("peluquería"),
    action: { es: "ver servicios y pedir cita", latam: "ver servicios y reservar turno" },
    question: { es: "¿La mayoría de citas os llegan por teléfono o por WhatsApp?", latam: "¿La mayoría de turnos les llegan por teléfono o por WhatsApp?" },
    proof: same("las clientas repiten"),
  },
  beauty: {
    plural: { es: "centros de estética", latam: "centros de estética" },
    search: { es: "centro de estética", latam: "centro de estética" },
    action: { es: "ver tratamientos y reservar", latam: "ver tratamientos y agendar" },
    question: { es: "¿Qué tratamiento os gustaría vender más?", latam: "¿Qué tratamiento les gustaría vender más?" },
    proof: same("las clientas repiten"),
  },
  dental: {
    plural: same("clínicas dentales"),
    search: { es: "dentista", latam: "dentista" },
    action: { es: "ver tratamientos y pedir cita", latam: "ver tratamientos y agendar una cita" },
    question: { es: "¿Qué tratamiento os gustaría que os pidieran más, implantes, ortodoncia…?", latam: "¿Qué tratamiento les gustaría que les pidieran más, implantes, ortodoncia…?" },
    proof: same("los pacientes confían"),
  },
  physio: {
    plural: same("fisioterapeutas"),
    search: same("fisioterapeuta"),
    action: { es: "ver qué tratáis y pedir cita", latam: "ver qué tratan y agendar una cita" },
    question: { es: "¿Os llegan pacientes nuevos solo por recomendación?", latam: "¿Les llegan pacientes nuevos solo por recomendación?" },
    proof: same("los pacientes vuelven"),
  },
  clinic: {
    plural: same("clínicas"),
    search: same("clínica"),
    action: { es: "ver especialidades y pedir cita", latam: "ver especialidades y agendar" },
    question: { es: "¿Cómo os encuentran ahora los pacientes nuevos?", latam: "¿Cómo los encuentran ahora los pacientes nuevos?" },
    proof: same("los pacientes confían"),
  },
  restaurant: {
    plural: same("restaurantes"),
    search: same("restaurante"),
    action: { es: "ver la carta y reservar mesa", latam: "ver el menú y reservar mesa" },
    question: { es: "¿Las reservas os llegan sobre todo por teléfono?", latam: "¿Las reservas les llegan sobre todo por teléfono?" },
    proof: same("se come bien"),
  },
  cafe: {
    plural: { es: "cafeterías", latam: "cafeterías" },
    search: same("cafetería"),
    action: { es: "ver la carta y los horarios", latam: "ver el menú y los horarios" },
    question: { es: "¿Hacéis encargos o desayunos para empresas?", latam: "¿Hacen pedidos o desayunos para empresas?" },
    proof: same("la gente repite"),
  },
  garage: {
    plural: same("talleres"),
    search: { es: "taller mecánico", latam: "taller mecánico" },
    action: { es: "pedir presupuesto y cita sin llamar", latam: "pedir cotización y cita sin llamar" },
    question: { es: "¿Os piden mucho presupuesto por teléfono?", latam: "¿Les piden mucha cotización por teléfono?" },
    proof: same("la gente se fía"),
  },
  trades: {
    plural: { es: "profesionales de reformas", latam: "profesionales de remodelaciones" },
    search: { es: "reformas", latam: "remodelaciones" },
    action: { es: "ver trabajos hechos y pedir presupuesto", latam: "ver trabajos hechos y pedir cotización" },
    question: { es: "¿Los clientes nuevos os llegan por recomendación?", latam: "¿Los clientes nuevos les llegan por recomendación?" },
    proof: { es: "cumplís con lo que prometéis", latam: "cumplen con lo que prometen" },
  },
  gym: {
    plural: same("gimnasios"),
    search: same("gimnasio"),
    action: { es: "ver horarios y tarifas y apuntarse", latam: "ver horarios y precios e inscribirse" },
    question: { es: "¿Cuándo os entra más gente, en septiembre y enero?", latam: "¿Cuándo les entra más gente, a inicio de año?" },
    proof: same("la gente está contenta"),
  },
  realestate: {
    plural: same("inmobiliarias"),
    search: same("inmobiliaria"),
    action: { es: "ver los pisos que tenéis y contactar", latam: "ver las propiedades que tienen y contactar" },
    question: { es: "¿Captáis más por portales o por la zona?", latam: "¿Captan más por portales o por la zona?" },
    proof: { es: "los clientes os recomiendan", latam: "los clientes los recomiendan" },
  },
  legal: {
    plural: { es: "despachos", latam: "despachos" },
    search: { es: "abogado", latam: "abogado" },
    action: { es: "ver en qué estáis especializados y pedir una consulta", latam: "ver en qué se especializan y pedir una consulta" },
    question: { es: "¿Qué tipo de asunto os gustaría llevar más?", latam: "¿Qué tipo de caso les gustaría llevar más?" },
    proof: same("los clientes confían"),
  },
  shop: {
    plural: same("tiendas"),
    search: same("tienda"),
    action: { es: "ver lo que vendéis y los horarios", latam: "ver lo que venden y los horarios" },
    question: { es: "¿Os preguntan mucho si tenéis algo en concreto antes de venir?", latam: "¿Les preguntan mucho si tienen algo antes de venir?" },
    proof: { es: "atendéis bien", latam: "atienden bien" },
  },
  vet: {
    plural: same("clínicas veterinarias"),
    search: same("veterinario"),
    action: { es: "ver horarios y urgencias y pedir cita", latam: "ver horarios y urgencias y agendar" },
    question: { es: "¿Atendéis urgencias fuera de horario?", latam: "¿Atienden urgencias fuera de horario?" },
    proof: { es: "cuidáis bien a los animales", latam: "cuidan bien a los animales" },
  },
  academy: {
    plural: same("academias"),
    search: same("academia"),
    action: { es: "ver cursos y horarios y apuntarse", latam: "ver cursos y horarios e inscribirse" },
    question: { es: "¿Cuándo abrís matrícula para el próximo curso?", latam: "¿Cuándo abren inscripciones para el próximo ciclo?" },
    proof: same("los alumnos aprueban"),
  },
  photo: {
    plural: same("fotógrafos"),
    search: same("fotógrafo"),
    action: { es: "ver tus trabajos y pedir presupuesto", latam: "ver tus trabajos y pedir cotización" },
    question: { es: "¿Bodas, empresas o un poco de todo?", latam: "¿Bodas, empresas o un poco de todo?" },
    proof: same("los clientes repiten"),
  },
  cleaning: {
    plural: { es: "empresas de limpieza", latam: "empresas de limpieza" },
    search: { es: "empresa de limpieza", latam: "empresa de limpieza" },
    action: { es: "pedir presupuesto en un minuto", latam: "pedir cotización en un minuto" },
    question: { es: "¿Trabajáis más con comunidades, oficinas o casas?", latam: "¿Trabajan más con oficinas o casas?" },
    proof: { es: "cumplís", latam: "cumplen" },
  },
  generic: {
    plural: { es: "negocios de la zona", latam: "negocios de la zona" },
    search: { es: "negocio", latam: "negocio" },
    action: { es: "ver lo que hacéis y contactar sin llamar", latam: "ver lo que hacen y contactar sin llamar" },
    question: { es: "¿Cómo os llegan ahora los clientes nuevos?", latam: "¿Cómo les llegan ahora los clientes nuevos?" },
    proof: { es: "hacéis bien vuestro trabajo", latam: "hacen bien su trabajo" },
  },
};

const RULES: [NicheKey, RegExp][] = [
  ["barber", /barber|barbería|barbero/i],
  ["hair", /peluquer|salon|salón|estilista|hair/i],
  ["beauty", /est[eé]tica|u[ñn]as|nails|spa|depila|belleza|beauty|maquillaje|pesta[ñn]as/i],
  ["dental", /dental|dentist|odont|ortodon/i],
  ["physio", /fisio|osteop|quiropr|kinesi/i],
  ["vet", /veterin|mascota|pet/i],
  ["clinic", /cl[ií]nica|m[eé]dic|psic[oó]log|nutrici|podolog|[oó]ptica/i],
  ["restaurant", /restaur|taquer|pizzer|marisquer|asador|parrilla|sushi|bar\b|tapas|cocina|comida/i],
  ["cafe", /caf[eé]|cafeter|panader|pasteler|helader|brunch/i],
  ["garage", /taller|mec[aá]nic|neum[aá]tic|chapa|automotr|carrocer|garage|auto/i],
  ["trades", /reforma|remodel|construc|fontaner|plomer|electricist|pintor|carpinter|cerrajer|alba[ñn]il|climatiz/i],
  ["gym", /gimnas|gym|crossfit|yoga|pilates|fitness|box/i],
  ["realestate", /inmobili|real estate|bienes ra[ií]ces/i],
  ["legal", /abogad|despacho|asesor|gestor|notar|legal|lawyer/i],
  ["academy", /academ|escuela|colegio|formaci|idiomas|clases|autoescuela/i],
  ["photo", /fot[oó]graf|estudio de foto|v[ií]deo|wedding/i],
  ["cleaning", /limpieza|cleaning|lavander/i],
  ["shop", /tienda|boutique|floristr|ferreter|zapater|joyer|librer|store|shop/i],
];

/** Niche from the searched text first, then from the business name. */
export function detectNiche(...texts: (string | null | undefined)[]): NicheKey {
  for (const text of texts) {
    if (!text) continue;
    for (const [key, re] of RULES) if (re.test(text)) return key;
  }
  return "generic";
}
