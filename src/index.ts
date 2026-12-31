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

const reportEntrySchema = z.object({
  test: z.string(),
  status: z.enum(["passed", "failed", "flaky", "skipped"]),
  durationMs: z.number().nonnegative().optional(),
  error: z.string().optional(),
});

const playwrightReportSchema = z.object({
  suite: z.string().optional(),
  durationMs: z.number().nonnegative().optional(),
  results: z.array(reportEntrySchema),
});

server.registerTool(
  "summarize_test_report",
  {
    title: "Summarize Test Report",
    description:
      "Lee un reporte JSON de pruebas dentro del proyecto y devuelve conteos por estado, duración y detalle de fallos/flaky.",
    inputSchema: {
      filePath: z
        .string()
        .describe(
          "Ruta relativa al archivo JSON de reporte dentro del proyecto",
        ),
    },
  },
  async ({ filePath }) => {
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
          { type: "text", text: "Usa una ruta relativa dentro del proyecto." },
        ],
      };
    }

    let realPath: string;
    try {
      realPath = await fs.realpath(resolvedPath);
    } catch {
      return {
        isError: true,
        content: [
          { type: "text", text: "No se pudo leer el archivo indicado." },
        ],
      };
    }

    const realRelative = path.relative(projectRoot, realPath);
    if (
      realRelative === ".." ||
      realRelative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(realRelative)
    ) {
      return {
        isError: true,
        content: [
          { type: "text", text: "Ruta fuera del proyecto no permitida." },
        ],
      };
    }

    let parsedJson: unknown;
    try {
      const raw = await fs.readFile(realPath, "utf-8");
      parsedJson = JSON.parse(raw);
    } catch {
      return {
        isError: true,
        content: [
          { type: "text", text: "El archivo no contiene un JSON válido." },
        ],
      };
    }

    const parsed = playwrightReportSchema.safeParse(parsedJson);
    if (!parsed.success) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: "El JSON no coincide con el esquema esperado de reporte de pruebas.",
          },
        ],
      };
    }

    const { suite, durationMs, results } = parsed.data;
    const counts = { passed: 0, failed: 0, flaky: 0, skipped: 0 };
    const issues: string[] = [];

    for (const item of results) {
      counts[item.status] += 1;
      if (item.status === "failed" || item.status === "flaky") {
        issues.push(
          `- [${item.status.toUpperCase()}] ${item.test}${item.error ? `: ${item.error}` : ""}`,
        );
      }
    }

    const summary = [
      `Suite: ${suite ?? "sin nombre"}`,
      `Archivo: ${realRelative.replaceAll("\\", "/")}`,
      durationMs !== undefined ? `Duración total: ${durationMs} ms` : null,
      `Total tests: ${results.length} (passed: ${counts.passed}, failed: ${counts.failed}, flaky: ${counts.flaky}, skipped: ${counts.skipped})`,
      issues.length > 0
        ? `\nFallos / Flaky:\n${issues.join("\n")}`
        : "\nSin fallos ni flaky.",
    ]
      .filter((line): line is string => line !== null)
      .join("\n");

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
