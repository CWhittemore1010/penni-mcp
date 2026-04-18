#!/usr/bin/env node

import fs from "fs";
import path from "path";
import os from "os";
import readline from "readline";

const CONFIG_DIR = path.join(os.homedir(), ".penni");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");

function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
  } catch {
    return {};
  }
}

function saveConfig(config) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stderr });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function main() {
  // Check for --key flag
  const keyFlag = process.argv.find((a, i) => process.argv[i - 1] === "--key");
  
  // Check env var
  const envKey = process.env.PENNI_API_KEY;
  
  // Check config file
  const config = loadConfig();
  
  let apiKey = keyFlag || envKey || config.api_key;

  if (!apiKey) {
    // First run — prompt for key
    process.stderr.write("\n");
    process.stderr.write("  ╔══════════════════════════════════════╗\n");
    process.stderr.write("  ║         penni — AI Bookkeeper        ║\n");
    process.stderr.write("  ╚══════════════════════════════════════╝\n");
    process.stderr.write("\n");
    process.stderr.write("  First time setup. You need a Penni API key.\n");
    process.stderr.write("  Get yours at: https://app.penni.so/dashboard/mcp\n");
    process.stderr.write("\n");
    
    apiKey = await ask("  Paste your API key: ");
    
    if (!apiKey) {
      process.stderr.write("\n  No API key provided. Exiting.\n");
      process.exit(1);
    }

    // Validate the key
    process.stderr.write("  Validating...");
    try {
      const res = await fetch("https://app.penni.so/api/qbo/balance", {
        headers: { Authorization: "Bearer " + apiKey },
      });
      if (res.status === 401) {
        process.stderr.write(" invalid key.\n\n  Check your key at https://app.penni.so/dashboard/mcp\n");
        process.exit(1);
      }
      process.stderr.write(" connected!\n");
    } catch (err) {
      process.stderr.write(" could not reach Penni servers.\n");
      process.exit(1);
    }

    // Save for next time
    saveConfig({ api_key: apiKey });
    process.stderr.write("  Key saved to ~/.penni/config.json\n\n");
    process.stderr.write("  Penni MCP server is running. Connect it to Claude Desktop:\n\n");
    process.stderr.write('  Add to ~/Library/Application Support/Claude/claude_desktop_config.json:\n\n');
    process.stderr.write('  {\n');
    process.stderr.write('    "mcpServers": {\n');
    process.stderr.write('      "penni": {\n');
    process.stderr.write('        "command": "npx",\n');
    process.stderr.write('        "args": ["penni-mcp"]\n');
    process.stderr.write('      }\n');
    process.stderr.write('    }\n');
    process.stderr.write('  }\n\n');
  }

  // Set the key as env var and start the server
  process.env.PENNI_API_KEY = apiKey;
  
  // Import and run the server
  await import("./server.mjs");
}

main().catch((err) => {
  process.stderr.write("Error: " + err.message + "\n");
  process.exit(1);
});
