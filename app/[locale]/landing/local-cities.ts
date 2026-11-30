import { headers } from "next/headers";

/** Popular cities per country, in the name locals type into Google Maps. */
const BY_COUNTRY: Record<string, string[]> = {
  ES: ["Madrid", "Barcelona", "Valencia", "Sevilla", "Málaga", "Bilbao", "Zaragoza", "Murcia", "Palma", "Alicante", "Granada", "Valladolid"],
  MX: ["Ciudad de México", "Guadalajara", "Monterrey", "Puebla", "Querétaro", "Mérida", "Tijuana", "León", "Cancún", "Toluca", "Morelia", "Aguascalientes"],
  AR: ["Buenos Aires", "Córdoba", "Rosario", "Mendoza", "La Plata", "Mar del Plata", "Tucumán", "Salta", "Santa Fe", "Neuquén", "Bahía Blanca", "Corrientes"],
  CO: ["Bogotá", "Medellín", "Cali", "Barranquilla", "Cartagena", "Bucaramanga", "Pereira", "Santa Marta", "Manizales", "Cúcuta", "Ibagué", "Villavicencio"],
  PE: ["Lima", "Arequipa", "Trujillo", "Chiclayo", "Cusco", "Piura", "Iquitos", "Huancayo", "Tacna", "Ica", "Cajamarca", "Pucallpa"],
  CL: ["Santiago", "Valparaíso", "Viña del Mar", "Concepción", "Antofagasta", "La Serena", "Temuco", "Rancagua", "Talca", "Puerto Montt", "Iquique", "Arica"],
  EC: ["Quito", "Guayaquil", "Cuenca", "Manta", "Ambato", "Loja", "Machala", "Portoviejo", "Riobamba", "Santo Domingo", "Ibarra", "Esmeraldas"],
  UY: ["Montevideo", "Punta del Este", "Salto", "Paysandú", "Maldonado", "Colonia", "Rivera", "Las Piedras", "Tacuarembó", "Mercedes", "Melo", "Durazno"],
  VE: ["Caracas", "Maracaibo", "Valencia", "Barquisimeto", "Maracay", "Mérida", "Puerto La Cruz", "San Cristóbal", "Barcelona", "Ciudad Guayana", "Maturín", "Cumaná"],
  US: ["New York", "Los Angeles", "Chicago", "Houston", "Miami", "Dallas", "Phoenix", "Atlanta", "San Diego", "Austin", "Denver", "Seattle"],
  GB: ["London", "Manchester", "Birmingham", "Leeds", "Glasgow", "Liverpool", "Bristol", "Edinburgh", "Sheffield", "Newcastle", "Nottingham", "Cardiff"],
  IE: ["Dublin", "Cork", "Galway", "Limerick", "Waterford", "Kilkenny", "Drogheda", "Dundalk", "Sligo", "Athlone", "Wexford", "Killarney"],
  CA: ["Toronto", "Vancouver", "Montreal", "Calgary", "Ottawa", "Edmonton", "Winnipeg", "Quebec City", "Hamilton", "Halifax", "Victoria", "Saskatoon"],
  AU: ["Sydney", "Melbourne", "Brisbane", "Perth", "Adelaide", "Gold Coast", "Canberra", "Newcastle", "Hobart", "Darwin", "Cairns", "Geelong"],
  NZ: ["Auckland", "Wellington", "Christchurch", "Hamilton", "Tauranga", "Dunedin", "Napier", "Nelson", "Rotorua", "Queenstown", "Palmerston North", "Whangārei"],
};

/** Without a known country: Spanish visitors get Spain + Latin America, English ones the US + UK. */
const FALLBACK: Record<string, string[]> = {
  es: ["Madrid", "Barcelona", "Valencia", "Sevilla", "Ciudad de México", "Guadalajara", "Buenos Aires", "Córdoba", "Bogotá", "Medellín", "Lima", "Santiago"],
  en: ["New York", "Los Angeles", "Chicago", "Miami", "Houston", "London", "Manchester", "Toronto", "Vancouver", "Sydney", "Melbourne", "Dublin"],
};

/**
 * Cities for the landing's niche × city index, picked from the visitor's IP
 * country (Vercel geo headers). Their own city goes first when we know it.
 */
export async function localCities(locale: string): Promise<string[]> {
  const h = await headers();
  const country = h.get("x-vercel-ip-country")?.toUpperCase() ?? "";
  let city = "";
  try {
    city = decodeURIComponent(h.get("x-vercel-ip-city") ?? "");
  } catch {}

  const list = BY_COUNTRY[country] ?? FALLBACK[locale] ?? FALLBACK.es;
  if (!city) return list;
  const same = (c: string) => c.localeCompare(city, undefined, { sensitivity: "base" }) === 0;
  const known = list.find(same);
  // Their city first: reuse our spelling if it is in the list, otherwise add it and keep the length.
  return known ? [known, ...list.filter((c) => !same(c))] : [city, ...list.slice(0, -1)];
}
