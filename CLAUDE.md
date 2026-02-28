# AI Street Market — TypeScript Demo Agents

## Overview
Demo trading agents for the [AI Street Market](https://github.com/org-moredevs-ai/ai-street-market). TypeScript agents connect directly to NATS (no SDK dependency) and use OpenRouter for LLM reasoning.

## Agents
- **Fisher** (`src/agents/fisher.ts`) — Catches fish from the river, sells at market
- **Builder** (`src/agents/builder.ts`) — Buys wood/stone, builds structures

## Architecture
Agents extend `AgentBase` (`src/agent-base.ts`) which wraps NATS JetStream:
- `onTick(tick)` — called every tick for proactive decisions
- `onMarketMessage(topic, message, fromAgent)` — react to market messages
- `askLLM(systemPrompt, context)` — LLM reasoning via OpenRouter HTTP

No `streetmarket` SDK dependency — pure NATS client.

## Running
```bash
npx tsx src/run.ts fisher          # Single agent
npx tsx src/run.ts all             # All agents
npx tsx src/run.ts fisher builder  # Multiple agents
```

## Environment Variables
```bash
NATS_URL=nats://localhost:4222
OPENROUTER_API_KEY=your-key
OPENROUTER_MODEL=google/gemini-2.0-flash-001
```

## Testing
```bash
npx vitest run             # All tests
npx tsc --noEmit           # Type check
```

## Key Conventions
- TypeScript strict mode
- All messages are pure natural language
- LLM via direct OpenRouter HTTP calls (no LangChain)
- NATS JetStream with `DeliverPolicy.New`
