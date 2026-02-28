import { describe, it, expect } from "vitest";
import {
  Topics,
  allMarketTopics,
  toTopicPath,
  toNatsSubject,
  createEnvelope,
} from "../src/types.js";

describe("Topics", () => {
  it("has correct NATS subjects", () => {
    expect(Topics.SQUARE).toBe("market.square");
    expect(Topics.TRADES).toBe("market.trades");
    expect(Topics.BANK).toBe("market.bank");
    expect(Topics.WEATHER).toBe("market.weather");
    expect(Topics.PROPERTY).toBe("market.property");
    expect(Topics.NEWS).toBe("market.news");
    expect(Topics.THOUGHTS).toBe("market.thoughts");
    expect(Topics.TICK).toBe("system.tick");
  });

  it("generates correct agent inbox", () => {
    expect(Topics.agentInbox("fisher")).toBe("agent.fisher.inbox");
    expect(Topics.agentInbox("baker-hugo")).toBe("agent.baker-hugo.inbox");
  });
});

describe("allMarketTopics", () => {
  it("returns all topics including agent inbox", () => {
    const topics = allMarketTopics("fisher");
    expect(topics).toContain("system.tick");
    expect(topics).toContain("market.square");
    expect(topics).toContain("market.trades");
    expect(topics).toContain("agent.fisher.inbox");
    expect(topics).toContain("market.thoughts");
    expect(topics).toHaveLength(9);
  });
});

describe("toTopicPath", () => {
  it("converts NATS subject to topic path", () => {
    expect(toTopicPath("market.square")).toBe("/market/square");
    expect(toTopicPath("agent.fisher.inbox")).toBe("/agent/fisher/inbox");
    expect(toTopicPath("system.tick")).toBe("/system/tick");
  });
});

describe("toNatsSubject", () => {
  it("converts topic path to NATS subject", () => {
    expect(toNatsSubject("/market/square")).toBe("market.square");
    expect(toNatsSubject("/agent/fisher/inbox")).toBe("agent.fisher.inbox");
    expect(toNatsSubject("/system/tick")).toBe("system.tick");
  });
});

describe("createEnvelope", () => {
  it("creates a valid envelope", () => {
    const envelope = createEnvelope("fisher", "market.square", "Hello!", 42);

    expect(envelope.from).toBe("fisher");
    expect(envelope.topic).toBe("/market/square");
    expect(envelope.message).toBe("Hello!");
    expect(envelope.tick).toBe(42);
    expect(envelope.id).toBeTruthy();
    expect(envelope.timestamp).toBeGreaterThan(0);
  });

  it("generates unique IDs", () => {
    const e1 = createEnvelope("fisher", "market.square", "A", 1);
    const e2 = createEnvelope("fisher", "market.square", "B", 2);
    expect(e1.id).not.toBe(e2.id);
  });
});
