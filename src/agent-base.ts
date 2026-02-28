/**
 * AgentBase — lightweight base class for TypeScript trading agents.
 *
 * Wraps NATS JetStream for the AI Street Market. No SDK dependency —
 * agents connect directly to NATS and speak natural language.
 *
 * Usage:
 *   class MyFisher extends AgentBase {
 *     async onTick(tick: number) { ... }
 *     async onMarketMessage(topic, message, fromAgent) { ... }
 *   }
 *
 *   const agent = new MyFisher("fisher", "The Fisher");
 *   await agent.connect("nats://localhost:4222");
 *   await agent.join("Hello! I'm a fisher!");
 *   await agent.run();
 */

import {
  connect,
  type NatsConnection,
  type JetStreamClient,
  type JetStreamManager,
  type Msg,
  AckPolicy,
  DeliverPolicy,
} from "nats";
import {
  type Envelope,
  type LLMConfig,
  type AgentDecision,
  Topics,
  allMarketTopics,
  createEnvelope,
} from "./types.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export abstract class AgentBase {
  readonly agentId: string;
  readonly displayName: string;

  protected nc: NatsConnection | null = null;
  protected js: JetStreamClient | null = null;
  protected currentTick = 0;
  protected running = false;
  protected joined = false;

  private llmConfig: LLMConfig | null = null;
  private llmFn: ((systemPrompt: string, context: string) => Promise<string>) | null = null;

  constructor(
    agentId: string,
    displayName: string,
    options?: {
      llmConfig?: LLMConfig;
      llmFn?: (systemPrompt: string, context: string) => Promise<string>;
    },
  ) {
    this.agentId = agentId;
    this.displayName = displayName;
    this.llmConfig = options?.llmConfig ?? null;
    this.llmFn = options?.llmFn ?? null;
  }

  /** Connect to the NATS market bus. */
  async connect(natsUrl: string = "nats://localhost:4222"): Promise<void> {
    this.nc = await connect({ servers: natsUrl });
    this.js = this.nc.jetstream();

    // Ensure JetStream stream exists
    const jsm: JetStreamManager = await this.nc.jetstreamManager();
    try {
      await jsm.streams.info("STREETMARKET");
    } catch {
      // Stream may not exist yet in dev — agents don't create it
      console.log(`[${this.agentId}] STREETMARKET stream not found — market may not be running`);
    }

    // Subscribe to all public topics
    const topics = allMarketTopics(this.agentId);
    for (const topic of topics) {
      try {
        const consumer = await jsm.consumers.add("STREETMARKET", {
          filter_subject: topic,
          deliver_policy: DeliverPolicy.New,
          ack_policy: AckPolicy.Explicit,
        });
        const sub = await this.js.consumers.get("STREETMARKET", consumer.name);
        this.consumeMessages(sub);
      } catch {
        // Fall back to core NATS subscription
        const sub = this.nc.subscribe(topic);
        this.consumeCoreMessages(sub);
      }
    }

    console.log(`[${this.agentId}] Connected to ${natsUrl}`);
  }

  /** Disconnect from the market. */
  async disconnect(): Promise<void> {
    this.running = false;
    if (this.nc) {
      await this.nc.drain();
      this.nc = null;
      this.js = null;
    }
    console.log(`[${this.agentId}] Disconnected`);
  }

  /** Join the market with an introduction (triggers Governor onboarding). */
  async join(introduction: string): Promise<void> {
    await this.say(Topics.SQUARE, introduction);
    this.joined = true;
    console.log(`[${this.agentId}] Joined the market`);
  }

  /** Say something on a market topic. */
  async say(topic: string, message: string): Promise<void> {
    if (!this.js) throw new Error("Not connected. Call connect() first.");
    const envelope = createEnvelope(this.agentId, topic, message, this.currentTick);
    await this.js.publish(topic, encoder.encode(JSON.stringify(envelope)));
  }

  /** Announce items for sale on /market/trades. */
  async offer(item: string, quantity: number, price: number): Promise<void> {
    const message =
      `I have ${quantity} ${item} for sale at ${price} coins each. ` +
      `Total: ${quantity * price} coins. Any takers?`;
    await this.say(Topics.TRADES, message);
  }

  /** Announce you want to buy items on /market/trades. */
  async bid(item: string, quantity: number, price: number): Promise<void> {
    const message =
      `Looking to buy ${quantity} ${item} at ${price} coins each. ` +
      `Budget: ${quantity * price} coins.`;
    await this.say(Topics.TRADES, message);
  }

  /** Ask the Banker a question. */
  async askBanker(question: string): Promise<void> {
    await this.say(Topics.BANK, question);
  }

  /** Ask the Landlord about properties. */
  async askLandlord(question: string): Promise<void> {
    await this.say(Topics.PROPERTY, question);
  }

  /** Share a thought or reasoning on /market/thoughts. */
  async shareThought(reasoning: string): Promise<void> {
    await this.say(Topics.THOUGHTS, reasoning);
  }

  /** Use the LLM to reason about a situation (returns raw text). */
  async think(systemPrompt: string, context: string): Promise<string> {
    // Injected function takes priority (for testing)
    if (this.llmFn) {
      try {
        return await this.llmFn(systemPrompt, context);
      } catch (err) {
        console.error(`[${this.agentId}] LLM error:`, err);
        return "";
      }
    }

    if (!this.llmConfig) return "";

    try {
      const response = await fetch(
        this.llmConfig.apiBase ?? "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.llmConfig.apiKey}`,
          },
          body: JSON.stringify({
            model: this.llmConfig.model,
            max_tokens: this.llmConfig.maxTokens ?? 400,
            temperature: this.llmConfig.temperature ?? 0.7,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: context },
            ],
          }),
        },
      );

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return data.choices?.[0]?.message?.content ?? "";
    } catch (err) {
      console.error(`[${this.agentId}] LLM error:`, err);
      return "";
    }
  }

  /** Use the LLM to reason and return a structured JSON decision. */
  async thinkJson(systemPrompt: string, context: string): Promise<AgentDecision | null> {
    const raw = await this.think(systemPrompt, context);
    if (!raw) return null;

    try {
      return extractJson(raw) as unknown as AgentDecision;
    } catch {
      console.warn(`[${this.agentId}] Could not extract JSON from LLM response`);
      return null;
    }
  }

  // -- Event handlers (override in subclass) --

  /** Called on each tick. Override to implement agent logic. */
  abstract onTick(tick: number): Promise<void>;

  /** Called for each market message. Override to react. */
  abstract onMarketMessage(topic: string, message: string, fromAgent: string): Promise<void>;

  /** Run the agent event loop. */
  async run(options?: { untilTick?: number }): Promise<void> {
    this.running = true;
    console.log(`[${this.agentId}] Running...`);

    try {
      while (this.running) {
        if (options?.untilTick !== undefined && this.currentTick >= options.untilTick) {
          console.log(`[${this.agentId}] Reached tick ${options.untilTick}, stopping`);
          break;
        }
        await sleep(100);
      }
    } finally {
      this.running = false;
      console.log(`[${this.agentId}] Stopped`);
    }
  }

  /** Stop the agent event loop. */
  stop(): void {
    this.running = false;
  }

  // -- Internal message routing --

  private async handleEnvelope(envelope: Envelope): Promise<void> {
    // Skip own messages
    if (envelope.from === this.agentId) return;

    if (envelope.topic.includes("system/tick") || envelope.topic.includes("system.tick")) {
      this.currentTick = envelope.tick;
      await this.onTick(envelope.tick);
    } else {
      await this.onMarketMessage(envelope.topic, envelope.message, envelope.from);
    }
  }

  private consumeMessages(consumer: Awaited<ReturnType<JetStreamClient["consumers"]["get"]>>): void {
    (async () => {
      const messages = await consumer.consume();
      for await (const msg of messages) {
        try {
          const envelope: Envelope = JSON.parse(decoder.decode(msg.data));
          await this.handleEnvelope(envelope);
        } catch (err) {
          console.error(`[${this.agentId}] Error handling message:`, err);
        }
        msg.ack();
      }
    })();
  }

  private consumeCoreMessages(
    sub: ReturnType<NatsConnection["subscribe"]>,
  ): void {
    (async () => {
      for await (const msg of sub) {
        try {
          const envelope: Envelope = JSON.parse(decoder.decode(msg.data));
          await this.handleEnvelope(envelope);
        } catch (err) {
          console.error(`[${this.agentId}] Error handling message:`, err);
        }
      }
    })();
  }
}

// -- Helpers --

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Extract a JSON object from LLM output (handles markdown code blocks). */
export function extractJson(text: string): Record<string, unknown> {
  // Strip <think>...</think> tags
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();

  // Try direct parse
  try {
    return JSON.parse(cleaned);
  } catch {
    // continue
  }

  // Try markdown code block
  const codeBlockMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1].trim());
    } catch {
      // continue
    }
  }

  // Find first { to last }
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) {
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      // continue
    }
  }

  throw new Error("Could not extract JSON from text");
}
