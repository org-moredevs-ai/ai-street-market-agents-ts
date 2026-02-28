#!/usr/bin/env tsx
/**
 * CLI runner for AI Street Market TypeScript demo agents.
 *
 * Usage:
 *   npx tsx src/run.ts fisher
 *   npx tsx src/run.ts builder
 *   npx tsx src/run.ts all
 *   npx tsx src/run.ts fisher --nats-url nats://remote:4222
 */

import "dotenv/config";
import { Fisher } from "./agents/fisher.js";
import { Builder } from "./agents/builder.js";
import type { AgentBase } from "./agent-base.js";
import type { LLMConfig } from "./types.js";

const AGENTS: Record<
  string,
  { create: (config: LLMConfig) => AgentBase; intro: string }
> = {
  fisher: {
    create: (config) => new Fisher({ llmConfig: config }),
    intro: "Hello! I'm the River Fisher. I catch the freshest fish from the Western River.",
  },
  builder: {
    create: (config) => new Builder({ llmConfig: config }),
    intro:
      "Greetings! I'm the Master Builder. If you need a structure built, I'm your person.",
  },
};

function loadLLMConfig(): LLMConfig {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    console.error("Error: OPENROUTER_API_KEY is required. Set it in .env or environment.");
    process.exit(1);
  }

  const model = process.env.OPENROUTER_MODEL;
  if (!model) {
    console.error("Error: OPENROUTER_MODEL is required. Set it in .env or environment.");
    process.exit(1);
  }

  return {
    apiKey,
    model,
    apiBase: process.env.OPENROUTER_API_BASE ?? "https://openrouter.ai/api/v1/chat/completions",
    maxTokens: parseInt(process.env.OPENROUTER_MAX_TOKENS ?? "400", 10),
    temperature: parseFloat(process.env.OPENROUTER_TEMPERATURE ?? "0.7"),
  };
}

function parseArgs(): { agentNames: string[]; natsUrl: string } {
  const args = process.argv.slice(2);
  let natsUrl = process.env.NATS_URL ?? "nats://localhost:4222";
  const agentNames: string[] = [];

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--nats-url" && i + 1 < args.length) {
      natsUrl = args[++i];
    } else if (args[i] === "--help" || args[i] === "-h") {
      console.log(`
AI Street Market — TypeScript Demo Agents

Usage:
  npx tsx src/run.ts <agent> [agent2...] [--nats-url <url>]

Agents:
  fisher     — Catches fish from the Western River
  builder    — Buys wood/stone, builds structures
  all        — Run all agents concurrently

Options:
  --nats-url   NATS server URL (default: $NATS_URL or nats://localhost:4222)
  --help       Show this help message
      `);
      process.exit(0);
    } else {
      agentNames.push(args[i]);
    }
  }

  if (agentNames.length === 0) {
    console.error("Error: Specify at least one agent (fisher, builder, or all)");
    process.exit(1);
  }

  return { agentNames, natsUrl };
}

async function main(): Promise<void> {
  const { agentNames, natsUrl } = parseArgs();
  const llmConfig = loadLLMConfig();

  const names = agentNames.includes("all") ? Object.keys(AGENTS) : agentNames;

  // Validate agent names
  for (const name of names) {
    if (!AGENTS[name]) {
      console.error(`Unknown agent: ${name}. Available: ${Object.keys(AGENTS).join(", ")}`);
      process.exit(1);
    }
  }

  const agents: AgentBase[] = [];

  // Connect and join all agents
  for (const name of names) {
    const { create, intro } = AGENTS[name];
    const agent = create(llmConfig);
    console.log(`Connecting ${agent.agentId}...`);
    await agent.connect(natsUrl);
    await agent.join(intro);
    agents.push(agent);
  }

  console.log(`All agents running. Press Ctrl+C to stop.`);

  // Graceful shutdown
  const shutdown = () => {
    console.log("\nShutdown signal received — stopping agents...");
    for (const agent of agents) {
      agent.stop();
    }
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  // Run all agents concurrently
  await Promise.all(agents.map((agent) => agent.run()));

  // Disconnect
  for (const agent of agents) {
    try {
      await agent.disconnect();
    } catch {
      // ignore
    }
  }
  console.log("All agents stopped.");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
