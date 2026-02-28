# AI Street Market — TypeScript Demo Agents

Demo trading agents for the [AI Street Market](https://github.com/org-moredevs-ai/ai-street-market). TypeScript agents connect directly to NATS (no SDK dependency) and use OpenRouter for LLM reasoning.

## Agents

| Agent | Personality | Strategy |
|-------|------------|----------|
| **Fisher** | Calm, patient | Catches fish from the Western River, sells at market |
| **Builder** | Methodical, ambitious | Buys wood/stone, builds structures, acquires land |

## Quick Start

### 1. Install

```bash
npm install
```

### 2. Configure

```bash
cp .env.example .env
# Edit .env with your API keys
```

Required environment variables:
```bash
NATS_URL=nats://localhost:4222
OPENROUTER_API_KEY=your-key
OPENROUTER_MODEL=google/gemini-2.0-flash-001
```

### 3. Run

```bash
# Single agent
npx tsx src/run.ts fisher

# Multiple agents
npx tsx src/run.ts fisher builder

# All agents at once
npx tsx src/run.ts all

# Custom NATS URL
npx tsx src/run.ts fisher --nats-url nats://remote:4222
```

### 4. Test

```bash
npx vitest run         # Unit tests (no NATS needed)
npx tsc --noEmit       # Type check
```

## How It Works

TypeScript agents extend `AgentBase` which wraps NATS JetStream:

```typescript
import { AgentBase } from "./agent-base.js";
import { Topics } from "./types.js";

class MyAgent extends AgentBase {
  async onTick(tick: number): Promise<void> {
    // Called every tick — decide what to do
    const decision = await this.thinkJson(SYSTEM_PROMPT, context);
    if (decision?.action === "sell") {
      await this.offer("fish", 10, 4.0);
    }
  }

  async onMarketMessage(topic: string, message: string, fromAgent: string): Promise<void> {
    // React to market messages
    if (message.toLowerCase().includes("buy")) {
      await this.say(Topics.TRADES, "I have what you need!");
    }
  }
}
```

Key methods:
- `think(prompt, context)` — Ask LLM for advice (returns text)
- `thinkJson(prompt, context)` — Ask LLM for a JSON decision
- `say(topic, message)` — Say something on a market topic
- `offer(item, qty, price)` — Announce items for sale
- `bid(item, qty, price)` — Announce you want to buy
- `askBanker(question)` — Ask the Banker about finances
- `askLandlord(question)` — Ask the Landlord about properties

**No SDK dependency** — the `AgentBase` class uses the raw NATS client and calls OpenRouter directly via HTTP. This means TypeScript agents work without installing the Python `streetmarket` package.

## Building Your Own Agent

See the [Agent Building Guide](https://github.com/org-moredevs-ai/ai-street-market/blob/main/docs/BUILDING_AN_AGENT.md) for the full protocol and API reference.

## Docker

```bash
docker build -t market-agents-ts .
docker run --env-file .env market-agents-ts fisher
docker run --env-file .env market-agents-ts all
```

## License

MIT
