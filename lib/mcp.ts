import type { McpAuthOptions } from "@clerk/mcp-tools/next";

/**
 * The exact URL MCP clients (ChatGPT, Claude) connect to. It is the token audience, so it
 * must match the MCP server registered in Clerk → Agents → MCP servers for this instance:
 * http://localhost:3000/mcp in development, https://tryhuntly.com/mcp in production.
 */
const resourceUrl = process.env.MCP_RESOURCE_URL ?? `${(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}/mcp`;

export const mcpAuthOptions = {
  resourceUrl,
  requiredScopes: ["profile"],
  // Every request needs a Huntly sign-in (also listing tools), so clients start OAuth right away.
  discoverable: false,
} satisfies McpAuthOptions;
