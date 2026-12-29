import process from "node:process";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({
  name: "qa-ai-kit",
  version: "0.1.0",
});

server.registerTool(
  "ping_qa",
  {
    title: "Ping QA",
    description:
      "Verifica que el servidor MCP de qa-ai-kit responde correctamente",
    inputSchema: {
      note: z
        .string()
        .optional()
        .describe("Nota opcional para devolver en el saludo"),
    },
  },
  async ({ note }) => {
    const message = note ? `qa-ai-kit listo: ${note}` : "qa-ai-kit listo";
    return {
      content: [{ type: "text", text: message }],
    };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("qa-ai-kit MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error starting MCP server:", error);
  process.exit(1);
});
