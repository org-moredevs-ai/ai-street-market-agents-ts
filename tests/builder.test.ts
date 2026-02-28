import { describe, it, expect, vi, beforeEach } from "vitest";
import { Builder } from "../src/agents/builder.js";

function createMockLLM() {
  return vi.fn(async (systemPrompt: string, context: string): Promise<string> => {
    const lower = context.toLowerCase();

    if (lower.includes("tick")) {
      return JSON.stringify({
        action: "buy_materials",
        message: "Looking to buy 20 bundles of wood at 3 coins each!",
        reasoning: "Need materials for the next project.",
      });
    }

    if (lower.includes("selling building materials") || lower.includes("selling wood")) {
      return "I'll take all the wood you have. What's your price?";
    }

    return JSON.stringify({ action: "rest", message: "", reasoning: "Resting." });
  });
}

describe("Builder", () => {
  let builder: Builder;
  let mockLLM: ReturnType<typeof createMockLLM>;

  beforeEach(() => {
    mockLLM = createMockLLM();
    builder = new Builder({ llmFn: mockLLM });
  });

  describe("initialization", () => {
    it("has correct agent ID", () => {
      expect(builder.agentId).toBe("builder");
    });

    it("has correct display name", () => {
      expect(builder.displayName).toBe("The Master Builder");
    });
  });

  describe("onTick", () => {
    it("skips non-action ticks", async () => {
      await builder.onTick(1);
      await builder.onTick(2);
      await builder.onTick(3);
      expect(mockLLM).not.toHaveBeenCalled();
    });

    it("acts on ticks divisible by 4", async () => {
      const saySpy = vi.spyOn(builder, "say").mockResolvedValue();

      await builder.onTick(4);

      expect(mockLLM).toHaveBeenCalled();
      expect(saySpy).toHaveBeenCalledWith(
        "market.trades",
        "Looking to buy 20 bundles of wood at 3 coins each!",
      );
    });

    it("checks land every 20 ticks", async () => {
      const askLandlordSpy = vi.spyOn(builder, "askLandlord").mockResolvedValue();

      await builder.onTick(20);

      expect(askLandlordSpy).toHaveBeenCalled();
      // LLM should not be called — land check is deterministic
      expect(mockLLM).not.toHaveBeenCalled();
    });
  });

  describe("onMarketMessage", () => {
    it("reacts to wood for sale", async () => {
      const saySpy = vi.spyOn(builder, "say").mockResolvedValue();

      await builder.onMarketMessage(
        "/market/trades",
        "10 bundles of wood for sale at 3 coins each!",
        "woodcutter",
      );

      expect(saySpy).toHaveBeenCalledWith(
        "market.trades",
        expect.stringContaining("wood"),
      );
    });

    it("reacts to stone for sale", async () => {
      const saySpy = vi.spyOn(builder, "say").mockResolvedValue();

      await builder.onMarketMessage(
        "/market/trades",
        "Fine stone for sale! Perfect for building!",
        "miner",
      );

      expect(saySpy).toHaveBeenCalled();
    });

    it("ignores unrelated trades", async () => {
      const saySpy = vi.spyOn(builder, "say").mockResolvedValue();

      await builder.onMarketMessage(
        "/market/trades",
        "Fresh bread for sale!",
        "baker",
      );

      expect(saySpy).not.toHaveBeenCalled();
    });

    it("tracks weather", async () => {
      // Should not error
      await builder.onMarketMessage("/market/weather", "Sunny day", "meteo");
    });

    it("tracks property info", async () => {
      // Should not error
      await builder.onMarketMessage(
        "/market/property",
        "Land available near the river",
        "landlord",
      );
    });
  });
});
