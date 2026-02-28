import { describe, it, expect, vi, beforeEach } from "vitest";
import { Fisher } from "../src/agents/fisher.js";

function createMockLLM() {
  return vi.fn(async (systemPrompt: string, context: string): Promise<string> => {
    const lower = context.toLowerCase();

    if (lower.includes("tick")) {
      return JSON.stringify({
        action: "sell_fish",
        message: "Fresh river fish! 4 coins each!",
        reasoning: "Time to sell the catch.",
      });
    }

    if (lower.includes("want fish") || lower.includes("they want fish")) {
      return "I've got fresh catch from this morning. How many do you need?";
    }

    return JSON.stringify({ action: "rest", message: "", reasoning: "Resting." });
  });
}

describe("Fisher", () => {
  let fisher: Fisher;
  let mockLLM: ReturnType<typeof createMockLLM>;

  beforeEach(() => {
    mockLLM = createMockLLM();
    fisher = new Fisher({ llmFn: mockLLM });
  });

  describe("initialization", () => {
    it("has correct agent ID", () => {
      expect(fisher.agentId).toBe("fisher");
    });

    it("has correct display name", () => {
      expect(fisher.displayName).toBe("The River Fisher");
    });
  });

  describe("onTick", () => {
    it("skips non-action ticks", async () => {
      await fisher.onTick(1);
      await fisher.onTick(2);
      expect(mockLLM).not.toHaveBeenCalled();
    });

    it("acts on ticks divisible by 3", async () => {
      // We need to mock say() since we're not connected
      const saySpy = vi.spyOn(fisher, "say").mockResolvedValue();

      await fisher.onTick(3);

      expect(mockLLM).toHaveBeenCalled();
      expect(saySpy).toHaveBeenCalledWith(
        "market.trades",
        "Fresh river fish! 4 coins each!",
      );
    });
  });

  describe("onMarketMessage", () => {
    it("tracks weather notes", async () => {
      await fisher.onMarketMessage("/market/weather", "Sunny skies", "meteo");
      // No public access to weatherNotes, but we can verify no error
    });

    it("reacts to storms", async () => {
      const saySpy = vi.spyOn(fisher, "say").mockResolvedValue();

      await fisher.onMarketMessage("/market/weather", "A storm is coming!", "meteo");

      expect(saySpy).toHaveBeenCalledWith(
        "market.square",
        "River's getting rough. Heading to shore.",
      );
    });

    it("responds to fish demand", async () => {
      const saySpy = vi.spyOn(fisher, "say").mockResolvedValue();

      await fisher.onMarketMessage(
        "/market/trades",
        "Looking to buy fresh fish for dinner!",
        "baker",
      );

      expect(saySpy).toHaveBeenCalledWith(
        "market.trades",
        expect.stringContaining("fresh catch"),
      );
    });

    it("ignores unrelated trades", async () => {
      const saySpy = vi.spyOn(fisher, "say").mockResolvedValue();

      await fisher.onMarketMessage(
        "/market/trades",
        "Fresh bread for sale!",
        "baker",
      );

      expect(saySpy).not.toHaveBeenCalled();
    });
  });
});
