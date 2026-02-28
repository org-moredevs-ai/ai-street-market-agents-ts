/**
 * AI Street Market protocol types for TypeScript agents.
 *
 * These types mirror the Python Envelope v2 format used by the market.
 * All communication is pure natural language — the `message` field
 * contains unstructured text, never JSON payloads.
 */

/** Envelope v2 — the standard message format on the market bus. */
export interface Envelope {
  id: string;
  from: string;
  topic: string;
  timestamp: number;
  tick: number;
  message: string;
}

/** Market topic constants (NATS subject format with dots). */
export const Topics = {
  SQUARE: "market.square",
  TRADES: "market.trades",
  BANK: "market.bank",
  WEATHER: "market.weather",
  PROPERTY: "market.property",
  NEWS: "market.news",
  THOUGHTS: "market.thoughts",
  TICK: "system.tick",
  agentInbox: (agentId: string) => `agent.${agentId}.inbox`,
} as const;

/** All public market topics an agent should subscribe to. */
export function allMarketTopics(agentId: string): string[] {
  return [
    Topics.TICK,
    Topics.SQUARE,
    Topics.TRADES,
    Topics.BANK,
    Topics.WEATHER,
    Topics.PROPERTY,
    Topics.NEWS,
    Topics.THOUGHTS,
    Topics.agentInbox(agentId),
  ];
}

/** Convert a NATS subject (dots) to a topic path (slashes). */
export function toTopicPath(subject: string): string {
  return "/" + subject.replace(/\./g, "/");
}

/** Convert a topic path (slashes) to a NATS subject (dots). */
export function toNatsSubject(topic: string): string {
  return topic.replace(/^\//, "").replace(/\//g, ".");
}

/** Create a new Envelope. */
export function createEnvelope(
  agentId: string,
  topic: string,
  message: string,
  tick: number,
): Envelope {
  return {
    id: crypto.randomUUID(),
    from: agentId,
    topic: toTopicPath(topic),
    timestamp: Date.now() / 1000,
    tick,
    message,
  };
}

/** LLM action decision returned by agent reasoning. */
export interface AgentDecision {
  action: string;
  message: string;
  reasoning?: string;
}

/** Configuration for the LLM. */
export interface LLMConfig {
  apiKey: string;
  model: string;
  apiBase?: string;
  maxTokens?: number;
  temperature?: number;
}
