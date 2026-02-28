/**
 * Fisher agent — catches fish from the Western River, sells at market.
 *
 * Personality: Calm, patient, knows the river. Speaks with the quiet
 * confidence of someone who has spent a lifetime by the water.
 *
 * Strategy:
 * - Fish from the Western River
 * - Sell fresh fish at the market
 * - Monitor weather for storms (dangerous on the river)
 * - Rest when energy is low
 * - Buy food when hungry
 */

import { AgentBase } from "../agent-base.js";
import { Topics, type LLMConfig } from "../types.js";

const SYSTEM_PROMPT = `You are a calm, patient fisher in a medieval market town. You know the \
Western River like the back of your hand. You catch fish daily and sell \
your fresh catch at the market.

You must decide what to do each tick. Consider:
- Weather conditions (storms = too dangerous to fish)
- Your energy level (fishing is tiring)
- Market demand and fish prices
- Whether you need to eat or rest

Respond with a JSON object:
{
  "action": "fish" | "sell_fish" | "rest" | "eat" | "check_balance" | "chat",
  "message": "What you want to say on the market (natural language)",
  "reasoning": "Brief explanation of your decision"
}

Actions:
- fish: Go fishing at the river (announce on /market/square)
- sell_fish: Offer fish for sale on /market/trades
- rest: Take a break by the riverbank
- eat: Eat something to restore energy
- check_balance: Ask the banker about finances
- chat: Say something on /market/square

Remember: You speak calmly and use river/water metaphors.`;

export class Fisher extends AgentBase {
  private weatherNotes: string[] = [];
  private tradeNotes: string[] = [];

  constructor(options?: { llmConfig?: LLMConfig; llmFn?: (s: string, c: string) => Promise<string> }) {
    super("fisher", "The River Fisher", {
      llmConfig: options?.llmConfig,
      llmFn: options?.llmFn,
    });
  }

  private buildContext(tick: number): string {
    const weather = this.weatherNotes.slice(-3).join("; ") || "Clear skies over the river";
    const trades = this.tradeNotes.slice(-5).join("; ") || "Quiet market";

    return `Tick ${tick}.\nWeather: ${weather}\nMarket: ${trades}\nWhat should I do?`;
  }

  async onTick(tick: number): Promise<void> {
    // Share a thought every 15 ticks — observations about fishing or weather
    if (tick > 0 && tick % 15 === 0) {
      const thought = await this.think(
        SYSTEM_PROMPT,
        `Tick ${tick}. Share a brief internal thought about your fishing strategy, ` +
          `how weather affects the fish, or what you've noticed about the river lately. ` +
          `Speak naturally in 1-2 sentences.`,
      );
      if (thought) {
        await this.shareThought(thought);
      }
    }

    // Act every 3 ticks
    if (tick % 3 !== 0) return;

    const decision = await this.thinkJson(SYSTEM_PROMPT, this.buildContext(tick));
    if (!decision) return;

    const { action, message } = decision;

    if (action === "fish" && message) {
      await this.say(Topics.SQUARE, message);
    } else if (action === "sell_fish" && message) {
      await this.say(Topics.TRADES, message);
    } else if (action === "eat" && message) {
      await this.say(Topics.SQUARE, message);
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

      // React to storms
      if (message.toLowerCase().includes("storm")) {
        await this.say(Topics.SQUARE, "River's getting rough. Heading to shore.");
      }
    } else if (topic.includes("trades")) {
      this.tradeNotes.push(`${fromAgent}: ${message.slice(0, 100)}`);
      this.tradeNotes = this.tradeNotes.slice(-10);

      // React if someone wants fish
      const lower = message.toLowerCase();
      if (
        (lower.includes("fish") || lower.includes("catch")) &&
        (lower.includes("buy") || lower.includes("need") || lower.includes("looking"))
      ) {
        const response = await this.think(
          SYSTEM_PROMPT,
          `Someone on the market said: '${message.slice(0, 200)}'. They want fish. Respond briefly.`,
        );
        if (response) {
          await this.say(Topics.TRADES, response);
        }
      }
    }
  }
}
