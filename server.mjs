import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import fs from "fs";
import path from "path";
import os from "os";

const API = "https://app.penni.so";

function getApiKey() {
  // 1. Environment variable
  if (process.env.PENNI_API_KEY) return process.env.PENNI_API_KEY;
  // 2. Config file
  try {
    const config = JSON.parse(fs.readFileSync(path.join(os.homedir(), ".penni", "config.json"), "utf8"));
    if (config.api_key) return config.api_key;
  } catch {}
  return null;
}

const KEY = getApiKey();
if (!KEY) {
  process.stderr.write("No API key found. Run 'npx penni-mcp' interactively first, or set PENNI_API_KEY.\n");
  process.exit(1);
}

async function call(urlPath, body) {
  const res = await fetch(API + urlPath, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + KEY },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function get(urlPath) {
  const res = await fetch(API + urlPath, {
    headers: { Authorization: "Bearer " + KEY },
  });
  return res.json();
}

const server = new McpServer({
  name: "penni",
  version: "1.0.0",
  description: "Penni AI Bookkeeper — manage your QuickBooks through conversation",
});

// ── Free tools ──────────────────────────────────────────────────────────────

server.tool(
  "penni_get_balance",
  "Get current bank account balances from QuickBooks",
  {},
  async () => {
    const data = await get("/api/qbo/balance");
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  "penni_get_pnl",
  "Get Profit & Loss report from QuickBooks",
  {
    start_date: z.string().optional().describe("Start date YYYY-MM-DD"),
    end_date: z.string().optional().describe("End date YYYY-MM-DD"),
  },
  async ({ start_date, end_date }) => {
    let urlPath = "/api/qbo/pnl";
    const params = [];
    if (start_date) params.push("start_date=" + start_date);
    if (end_date) params.push("end_date=" + end_date);
    if (params.length) urlPath += "?" + params.join("&");
    const data = await get(urlPath);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  "penni_get_invoices",
  "Get open and overdue invoices from QuickBooks",
  {},
  async () => {
    const data = await get("/api/qbo/invoices");
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }
);

// ── Paid tools ──────────────────────────────────────────────────────────────

server.tool(
  "penni_create_expense",
  "Create an expense entry in QuickBooks (requires Penni subscription)",
  {
    vendor: z.string().describe("Vendor name"),
    amount: z.number().describe("Amount in dollars"),
    category: z.string().describe("Expense category (e.g. Meals & Entertainment, Software & Subscriptions)"),
    date: z.string().optional().describe("Date YYYY-MM-DD (defaults to today)"),
    memo: z.string().optional().describe("Memo or description"),
  },
  async (args) => {
    const data = await call("/api/qbo/expense", args);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  "penni_create_invoice",
  "Create and optionally send an invoice through QuickBooks (requires Penni subscription)",
  {
    customer_name: z.string().describe("Customer name"),
    line_items: z.array(z.object({
      description: z.string().describe("Line item description"),
      amount: z.number().describe("Line item amount"),
    })).describe("Invoice line items"),
    due_date: z.string().describe("Due date YYYY-MM-DD"),
    send: z.boolean().optional().describe("Send the invoice to customer via email (default: false)"),
  },
  async (args) => {
    const data = await call("/api/qbo/invoice", args);
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }
);

server.tool(
  "penni_ask",
  "Ask Penni a bookkeeping question about your QuickBooks data",
  {
    question: z.string().describe("Your question about your finances or books"),
  },
  async ({ question }) => {
    const data = await call("/api/mcp/ask", { question });
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }
);

// ── Start server ────────────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
