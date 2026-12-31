# qa-ai-kit

Servidor **Model Context Protocol (MCP)** local construido en **TypeScript** para asistir en flujos de **QA Automation**. Permite a clientes MCP (como Claude Code, Cursor o el MCP Inspector) analizar logs de ejecución y resumir reportes estructurados de pruebas sin exponer rutas absolutas del equipo ni consumir APIs externas.

## ✨ Herramientas disponibles

| Tool                    | Descripción                                                                                                                                                                             | Entrada principal                                 |
| :---------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------ |
| `ping_qa`               | Comprobación rápida de conectividad del servidor MCP.                                                                                                                                   | —                                                 |
| `analyze_test_log`      | Lee un log de pruebas/CI y devuelve conteos de errores, warnings y las líneas relevantes.                                                                                               | `filePath` (ruta relativa), `maxLines` (opcional) |
| `summarize_test_report` | Parsea un reporte JSON de pruebas (formato Playwright), valida su esquema con Zod y devuelve conteos por estado (`passed`, `failed`, `flaky`, `skipped`), duración y detalle de fallos. | `filePath` (ruta relativa)                        |

## 🔒 Seguridad

- Las herramientas de lectura de archivos **exigen rutas relativas dentro del proyecto**.
- Se bloquean rutas absolutas y cualquier intento de _path traversal_ (`..`) tanto antes como después de resolver `realpath`.
- Los logs internos del servidor se separan por `stderr` para no interferir con el transporte **`stdio`**.

## 🛠️ Stack tecnológico

- **TypeScript** (ES Modules, `Node16`)
- **Node.js**
- **@modelcontextprotocol/sdk**
- **Zod** (validación de entradas y esquemas de reportes)

## 🚀 Instalación y uso

1. Clona el repositorio e instala dependencias:
   ```bash
   npm install

   ```
