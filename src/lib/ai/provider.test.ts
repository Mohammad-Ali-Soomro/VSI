import { afterEach, expect, it, vi } from "vitest";
const captures = vi.hoisted(() => ({ client: vi.fn(), provider: vi.fn() }));
vi.mock("openai", () => ({
  default: class {
    constructor(options: unknown) {
      captures.client(options);
    }
  },
}));
vi.mock("@openai/agents", () => ({
  OpenAIProvider: class {
    constructor(options: unknown) {
      captures.provider(options);
    }
  },
}));
import {
  boundedModelSettings,
  modelConfiguration,
  requireModel,
  createModelProvider,
} from "./provider";
import { conversationMode } from "../discovery/agent-config";
import { blueprintMode } from "../blueprint/agent";
import { sopMode } from "../workflows/agent";
import { containsCredential } from "../discovery/conversation";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it("isolates Groq credentials and fixes its host and Chat Completions transport", () => {
  vi.stubEnv("AI_PROVIDER", "groq");
  vi.stubEnv("GROQ_API_KEY", "unit-groq-key");
  vi.stubEnv("GROQ_DISCOVERY_MODEL", "openai/gpt-oss-120b");
  vi.stubEnv("OPENAI_API_KEY", "unit-other-key");
  const c = requireModel("DISCOVERY");
  expect(boundedModelSettings(c, 1800)).toEqual({
    maxTokens: 1800,
    store: false,
    reasoning: { effort: "low" },
  });
  expect(c.provenance).toBe("groq:openai/gpt-oss-120b");
  createModelProvider(c, 30000);
  expect(captures.client).toHaveBeenCalledWith({
    apiKey: "unit-groq-key",
    baseURL: "https://api.groq.com/openai/v1",
    maxRetries: 0,
    timeout: 30000,
  });
  expect(captures.provider).toHaveBeenCalledWith(
    expect.objectContaining({ useResponses: false }),
  );
});
it("missing Groq configuration cannot borrow OpenAI keys or silently mock", () => {
  vi.stubEnv("AI_PROVIDER", "groq");
  vi.stubEnv("MOCK_AI", "false");
  vi.stubEnv("GROQ_API_KEY", "");
  vi.stubEnv("OPENAI_API_KEY", "unit-key");
  vi.stubEnv("OPENAI_SOP_MODEL", "other-model");
  expect(modelConfiguration("SOP")).toBeNull();
  expect(() => requireModel("SOP")).toThrow("SETUP_REQUIRED");
  expect(sopMode()).toBe("unconfigured");
  expect(blueprintMode()).toBe("unconfigured");
});
it("unknown providers fail closed while explicit mock mode stays offline", () => {
  vi.stubEnv("AI_PROVIDER", "untrusted-host");
  expect(modelConfiguration("DISCOVERY")).toBeNull();
  vi.stubEnv("MOCK_AI", "true");
  vi.stubEnv("DISCOVERY_SIGNING_SECRET", "a".repeat(32));
  expect(conversationMode()).toBe("mock");
  expect(blueprintMode()).toBe("mock");
  expect(sopMode()).toBe("mock");
  expect(captures.client).not.toHaveBeenCalled();
});
it("keeps historical OpenAI settings and provenance compatible", () => {
  vi.stubEnv("AI_PROVIDER", "");
  vi.stubEnv("OPENAI_API_KEY", "unit-key");
  vi.stubEnv("OPENAI_BLUEPRINT_MODEL", "existing-model");
  const c = requireModel("BLUEPRINT");
  expect(boundedModelSettings(c, 6000)).toEqual({
    maxTokens: 6000,
    store: false,
  });
  expect(c.provenance).toBe("existing-model");
  createModelProvider(c, 45000);
  expect(captures.provider).toHaveBeenCalledWith(
    expect.objectContaining({ useResponses: true }),
  );
});
it("recognizes bare Groq keys as sensitive input", () => {
  expect(containsCredential("gsk_" + "x".repeat(40))).toBe(true);
  expect(containsCredential("Use Groq for a synthetic demo")).toBe(false);
});
