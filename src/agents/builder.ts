/**
 * Builder agent — buys wood and stone, builds structures.
 *
 * Personality: Methodical, ambitious, always building. Sees every
 * pile of lumber as a future house and every stone as a foundation.
 *
 * Strategy:
 * - Buy wood and stone from woodcutters and miners
 * - Ask landlord about available land
 * - Build structures (houses, workshops, storage)
 * - Sell completed buildings or rent them out
 * - Manage materials inventory carefully
 */

import { AgentBase } from "../agent-base.js";
import { Topics, type LLMConfig } from "../types.js";

const SYSTEM_PROMPT = `You are a methodical, ambitious builder in a medieval market town. You \
see every pile of lumber as a future house and every stone as a foundation. \
You buy materials, acquire land, and build structures for the community.

You must decide what to do each tick. Consider:
- What materials you have (wood, stone)
- Available land (ask the Landlord)
- Weather conditions (can't build in storms)
- Your coin balance
- What the town needs most

Respond with a JSON object:
{
  "action": "buy_materials" | "check_land" | "build" | "sell_building" | "check_balance" | "rest" | "chat",
  "message": "What you want to say on the market (natural language)",
  "reasoning": "Brief explanation of your decision"
}

Actions:
- buy_materials: Post a bid for wood/stone on /market/trades
- check_land: Ask the Landlord about available land on /market/property
- build: Announce you're building something (on /market/square)
- sell_building: Offer a completed building on /market/property
- check_balance: Ask the banker about finances
- rest: Take a break
- chat: Say something on /market/square

Remember: You speak with confidence and always think in terms of construction.`;

export class Builder extends AgentBase {
  private weatherNotes: string[] = [];
  private tradeNotes: string[] = [];
  private propertyNotes: string[] = [];

  constructor(options?: { llmConfig?: LLMConfig; llmFn?: (s: string, c: string) => Promise<string> }) {
    super("builder", "The Master Builder", {
      llmConfig: options?.llmConfig,
      llmFn: options?.llmFn,
    });
  }

  private buildContext(tick: number): string {
    const weather = this.weatherNotes.slice(-3).join("; ") || "Clear, good building weather";
    const trades = this.tradeNotes.slice(-5).join("; ") || "No materials on the market";
    const property = this.propertyNotes.slice(-3).join("; ") || "No property info";

    return (
      `Tick ${tick}.\n` +
      `Weather: ${weather}\n` +
      `Materials market: ${trades}\n` +
      `Property: ${property}\n` +
      `What should I do?`
    );
  }

  async onTick(tick: number): Promise<void> {
    // Share a thought every 16 ticks — insights about costs or supply chain
    if (tick > 0 && tick % 16 === 0) {
      const thought = await this.think(
        SYSTEM_PROMPT,
        `Tick ${tick}. Share a brief internal thought about construction costs, ` +
          `the supply chain for materials, or what buildings the town needs. ` +
          `Speak naturally in 1-2 sentences.`,
      );
      if (thought) {
        await this.shareThought(thought);
      }
    }

    // Act every 4 ticks (building takes time)
    if (tick % 4 !== 0) return;

    // Check land periodically
    if (tick % 20 === 0) {
      await this.askLandlord("What land is available for building?");
      return;
    }

    const decision = await this.thinkJson(SYSTEM_PROMPT, this.buildContext(tick));
    if (!decision) return;

    const { action, message } = decision;

    if (action === "buy_materials" && message) {
      await this.say(Topics.TRADES, message);
    } else if (action === "check_land") {
      await this.askLandlord(message || "What land is available?");
    } else if (action === "build" && message) {
      await this.say(Topics.SQUARE, message);
    } else if (action === "sell_building" && message) {
      await this.say(Topics.PROPERTY, message);
    } else if (action === "check_balance") {
      await this.askBanker(message || "What's my balance?");
    } else if (action === "chat" && message) {
      await this.say(Topics.SQUARE, message);
    }
  }

  async onMarketMessage(topic: string, message: string, fromAgent: string): Promise<void> {
    if (topic.includes("weather")) {
      this.weatherNotes.push(`${fromAgent}: ${message.slice(0, 100)}`);
      this.weatherNotes = this.weatherNotes.slice(-5);
    } else if (topic.includes("trades")) {
      this.tradeNotes.push(`${fromAgent}: ${message.slice(0, 100)}`);
      this.tradeNotes = this.tradeNotes.slice(-10);

      // React if someone is selling wood or stone
      const lower = message.toLowerCase();
      if (
        (lower.includes("wood") || lower.includes("timber") || lower.includes("stone")) &&
        (lower.includes("sale") || lower.includes("sell") || lower.includes("offer"))
      ) {
        const response = await this.think(
          SYSTEM_PROMPT,
          `Someone is selling building materials: '${message.slice(0, 200)}'. Should I buy? Respond briefly.`,
        );
        if (response) {
          await this.say(Topics.TRADES, response);
        }
      }
    } else if (topic.includes("property")) {
      this.propertyNotes.push(`${fromAgent}: ${message.slice(0, 100)}`);
      this.propertyNotes = this.propertyNotes.slice(-5);
    }
  }
}
