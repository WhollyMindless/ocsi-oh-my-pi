import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { bindCompletion } from "../src/completion.ts";

// Stub the SDK's completion entry so the binding's dynamic import resolves to
// a recorder instead of the wire. This isolates the adapter's contract: the
// per-call sampling it hands to completeSimple. (That completeSimple then
// carries temperature/reasoning to the provider wire is the SDK's behavior,
// verified separately — see the PR notes.)
let captured: Record<string, unknown> | undefined;
mock.module("@oh-my-pi/pi-ai", {
  exports: {
    completeSimple: async (
      _model: unknown,
      _context: unknown,
      options: Record<string, unknown>,
    ) => {
      captured = options;
      return { stopReason: "stop", content: [{ type: "text", text: "ok" }] };
    },
  },
});

function fakeContext() {
  const model = {
    provider: "openai",
    id: "gpt-test",
    api: "openai-completions",
  };
  return {
    model,
    modelRegistry: {
      resolver: () => "test-key",
      find: () => model,
    },
    sessionManager: { getSessionId: () => "sess-1" },
  };
}

test("per-call sampling reaches the completion options", async () => {
  captured = undefined;
  const binding = bindCompletion(fakeContext(), []);
  assert.ok(binding, "binding should be constructed");
  const answer = await binding.generateText("prompt", new AbortController().signal, {
    temp: 0,
    thinking: "off",
  });
  assert.equal(answer, "ok");
  assert.equal(captured?.temperature, 0);
  assert.equal(captured?.disableReasoning, true);
});

test("an absent knob leaves no sampling keys on the completion options", async () => {
  captured = undefined;
  const binding = bindCompletion(fakeContext(), []);
  assert.ok(binding);
  await binding.generateText("prompt", new AbortController().signal);
  assert.equal(captured && "temperature" in captured, false);
  assert.equal(captured && "reasoning" in captured, false);
  assert.equal(captured && "disableReasoning" in captured, false);
});

test("an effort-only knob sets reasoning and nothing else", async () => {
  captured = undefined;
  const binding = bindCompletion(fakeContext(), []);
  assert.ok(binding);
  await binding.generateText("prompt", new AbortController().signal, {
    thinking: "high",
  });
  assert.equal(captured?.reasoning, "high");
  assert.equal(captured && "temperature" in captured, false);
  assert.equal(captured && "disableReasoning" in captured, false);
});
