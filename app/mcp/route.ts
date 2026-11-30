import { isClerkAuthInfo, withClerkMcpAuth } from "@clerk/mcp-tools/next";
import type { AuthInfo } from "@modelcontextprotocol/server";
import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { mcpAuthOptions } from "@/lib/mcp";
import { getAccount, type Account } from "@/lib/team";
import {
  LEAD_STATUSES, ToolError, prepareWhatsApp, saveBusinesses, searchBusinesses, updateLeadStatus, whoToCallToday,
} from "@/lib/mcp-tools";

/**
 * Huntly for ChatGPT and Claude (remote MCP, OAuth through Clerk).
 * Tools work on the signed-in person's Huntly account with the same rules as the app.
 */

type Ctx = { http?: { authInfo?: AuthInfo } };
type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

const text = (value: unknown): ToolResult => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] });
const fail = (message: string): ToolResult => ({ content: [{ type: "text", text: message }], isError: true });

/** Resolves the Huntly account behind the OAuth token and runs the tool, turning known errors into messages. */
function withAccount<T>(run: (acc: Account, args: T) => Promise<unknown>) {
  return async (args: T, ctx: Ctx): Promise<ToolResult> => {
    const authInfo = ctx.http?.authInfo;
    if (!isClerkAuthInfo(authInfo)) return fail("Conecta tu cuenta de Huntly para usar esta herramienta.");
    try {
      const acc = await getAccount(authInfo.extra.userId);
      return text(await run(acc, args));
    } catch (error) {
      if (error instanceof ToolError) return fail(error.message);
      console.error("[mcp] tool failed", (error as Error)?.message);
      return fail("Huntly no ha podido completar la acción. Vuelve a intentarlo en un momento.");
    }
  };
}

const locale = z.enum(["es", "en"]).optional().describe("Language for messages: es (default) or en.");

const handler = createMcpHandler((server) => {
  server.registerTool(
    "search_businesses",
    {
      title: "Buscar negocios",
      description:
        "Search Google Maps for local businesses of a type in a city and score how likely they are to buy (note 0-10; higher = no website, phone and reviews). " +
        "Spends one of the user's monthly searches only if it finds real opportunities; repeating a search from the last 7 days is free. " +
        "Returns a searchId and numbered businesses (ref) to pass to save_businesses.",
      inputSchema: z.object({
        niche: z.string().min(2).max(80).describe("Type of business, e.g. 'clínicas dentales', 'barberías'."),
        city: z.string().min(2).max(80).describe("Neighbourhood or city, e.g. 'Chamberí, Madrid'."),
        limit: z.number().int().min(1).max(20).optional().describe("How many of the best results to return (default 10)."),
        locale,
      }),
      annotations: { readOnlyHint: false, openWorldHint: true, idempotentHint: false },
    },
    withAccount((acc, args: { niche: string; city: string; limit?: number; locale?: "es" | "en" }) => searchBusinesses(acc, args)),
  );

  server.registerTool(
    "save_businesses",
    {
      title: "Guardar en la cartera",
      description: "Save businesses from a previous search_businesses result into the user's Huntly portfolio (Guardados), by their ref numbers.",
      inputSchema: z.object({
        searchId: z.string().describe("The searchId returned by search_businesses."),
        refs: z.array(z.number().int().min(1)).min(1).max(20).describe("The ref numbers of the businesses to save."),
        niche: z.string().max(80).optional().describe("The niche searched, to tailor messages later."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    withAccount((acc, args: { searchId: string; refs: number[]; niche?: string }) => saveBusinesses(acc, args)),
  );

  server.registerTool(
    "who_to_call_today",
    {
      title: "A quién llamar hoy",
      description: "List who the user should call today from their Huntly portfolio: follow-ups due today or overdue first, then new businesses by score.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(30).optional().describe("Maximum number of businesses (default 10)."),
        mine: z.boolean().optional().describe("In an Agency team, only the businesses assigned to this person."),
      }),
      annotations: { readOnlyHint: true },
    },
    withAccount((acc, args: { limit?: number; mine?: boolean }) => whoToCallToday(acc, args)),
  );

  server.registerTool(
    "update_lead_status",
    {
      title: "Mover en la cartera",
      description:
        "Move a saved business to another stage. PENDIENTE=new, CONTACTADO=contacted/no answer, INTERESADO=interested, PROPUESTA=proposal sent, " +
        "NEGOCIACION=negotiating, CERRADO=won, PERDIDO=lost, DESCARTADO=discarded.",
      inputSchema: z.object({
        lead: z.string().min(1).describe("The business name (or part of it) or its id."),
        status: z.enum(LEAD_STATUSES).describe("The new stage."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    withAccount((acc, args: { lead: string; status: (typeof LEAD_STATUSES)[number] }) => updateLeadStatus(acc, args)),
  );

  server.registerTool(
    "prepare_whatsapp",
    {
      title: "Preparar el WhatsApp",
      description: "Write the WhatsApp message to send a saved business now (first message or follow-up), in the user's tone and signature, with a wa.me link that opens it.",
      inputSchema: z.object({
        lead: z.string().min(1).describe("The business name (or part of it) or its id."),
        locale,
      }),
      annotations: { readOnlyHint: true },
    },
    withAccount((acc, args: { lead: string; locale?: "es" | "en" }) => prepareWhatsApp(acc, args)),
  );
}, {
  serverInfo: { name: "Huntly", version: "1.0.0" },
  instructions:
    "Huntly finds local businesses that need what the user sells (often: no website) and manages their sales portfolio. " +
    "Typical flow: search_businesses → save_businesses with the best refs → who_to_call_today → prepare_whatsapp → update_lead_status. " +
    "Notes go from 0 to 10; 9-10 means call first. Answer in the user's language.",
});

const authHandler = withClerkMcpAuth(handler, mcpAuthOptions);

// Browser-based clients (e.g. MCP Inspector) need CORS to read the 401 challenge.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Mcp-Protocol-Version, Mcp-Session-Id, Mcp-Method, Mcp-Name",
  "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
};

async function corsAuthHandler(req: Request) {
  const response = await authHandler(req);
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(corsHeaders)) headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function preflight() {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export const maxDuration = 60;
export { corsAuthHandler as GET, corsAuthHandler as POST, corsAuthHandler as DELETE, preflight as OPTIONS };
