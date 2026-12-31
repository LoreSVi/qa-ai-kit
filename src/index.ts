import process from "node:process";
import fs from "node:fs/promises";
import path from "node:path";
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

server.registerTool(
  "analyze_test_log",
  {
    title: "Analyze Test Log",
    description:
      "Lee un archivo de log de pruebas/CI y devuelve las líneas con errores, warnings y un conteo rápido para diagnosticar fallos.",
    inputSchema: {
      filePath: z
        .string()
        .describe("Ruta relativa al archivo de log dentro del proyecto"),
      maxLines: z
        .number()
        .int()
        .min(1)
        .max(200)
        .optional()
        .describe(
          "Máximo de líneas de error/warning a devolver (por defecto 50)",
        ),
    },
  },
  async ({ filePath, maxLines = 50 }) => {
    if (path.isAbsolute(filePath) || filePath.split(/[\\/]+/).includes("..")) {
      return {
        isError: true,
        content: [
          { type: "text", text: "Usa una ruta relativa dentro del proyecto." },
        ],
      };
    }

    const projectRoot = await fs.realpath(process.cwd());
    const resolvedPath = path.resolve(projectRoot, filePath);
    const relativePath = path.relative(projectRoot, resolvedPath);

    if (
      relativePath === ".." ||
      relativePath.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relativePath)
    ) {
      return {
        isError: true,
        content: [
          { type: "text", text: "La ruta debe estar dentro del proyecto." },
        ],
      };
    }

    let content: string;

    try {
      const realPath = await fs.realpath(resolvedPath);
      const realRelativePath = path.relative(projectRoot, realPath);

      if (
        realRelativePath === ".." ||
        realRelativePath.startsWith(`..${path.sep}`) ||
        path.isAbsolute(realRelativePath)
      ) {
        return {
          isError: true,
          content: [
            { type: "text", text: "La ruta debe estar dentro del proyecto." },
          ],
        };
      }

      content = await fs.readFile(realPath, "utf-8");
    } catch {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: "No se pudo leer el archivo indicado.",
          },
        ],
      };
    }

    const lines = content.split(/\r?\n/).filter((line) => line.trim() !== "");
    const errorRegex = /\b(ERROR|FAIL|FAILED|Exception|Timeout|TypeError)\b/i;
    const warnRegex = /\b(WARN|WARNING)\b/i;

    const errors = lines.filter((line) => errorRegex.test(line));
    const warnings = lines.filter((line) => warnRegex.test(line));
    const relevant = [...errors, ...warnings].slice(0, maxLines);

    const summary = [
      `Archivo: ${relativePath}`,
      `Total líneas: ${lines.length}`,
      `Errores detectados: ${errors.length}`,
      `Warnings detectados: ${warnings.length}`,
      "",
      relevant.length > 0
        ? "Líneas relevantes:\n" + relevant.map((l) => `- ${l}`).join("\n")
        : "No se detectaron errores ni warnings.",
    ].join("\n");

    return {
      content: [{ type: "text", text: summary }],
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
