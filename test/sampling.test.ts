import { test } from "node:test";
import assert from "node:assert/strict";
import { toOmpCaptureSampling } from "../src/completion.ts";

// The core semantic block { temp?, thinking? } must translate to oh-my-pi's
// per-call sampling vocabulary { temperature?, reasoning?, disableReasoning? },
// staying additive: unknown/unsupported values are dropped, never thrown on.

test("temp maps to temperature", () => {
  assert.deepEqual(toOmpCaptureSampling({ temp: 0 }), { temperature: 0 });
  assert.deepEqual(toOmpCaptureSampling({ temp: 0.7 }), { temperature: 0.7 });
});

test("thinking 'off' maps to disableReasoning", () => {
  assert.deepEqual(toOmpCaptureSampling({ thinking: "off" }), {
    disableReasoning: true,
  });
});

test("thinking effort maps to reasoning", () => {
  assert.deepEqual(toOmpCaptureSampling({ thinking: "low" }), {
    reasoning: "low",
  });
  assert.deepEqual(toOmpCaptureSampling({ thinking: "high" }), {
    reasoning: "high",
  });
  // Effort literals beyond the core's named four ride through.
  assert.deepEqual(toOmpCaptureSampling({ thinking: "xhigh" }), {
    reasoning: "xhigh",
  });
});

test("temp and thinking combine", () => {
  assert.deepEqual(toOmpCaptureSampling({ temp: 0, thinking: "off" }), {
    temperature: 0,
    disableReasoning: true,
  });
});

test("a thinking value oh-my-pi cannot express is ignored", () => {
  assert.deepEqual(toOmpCaptureSampling({ thinking: "banana" }), {});
  // Core never emits "none" (it maps reasoning_effort "none" -> "off"), but a
  // stray one must not become a reasoning level.
  assert.deepEqual(toOmpCaptureSampling({ thinking: "none" }), {});
});

test("a non-finite or non-number temp is ignored", () => {
  assert.deepEqual(toOmpCaptureSampling({ temp: Number.NaN }), {});
  assert.deepEqual(toOmpCaptureSampling({ temp: Number.POSITIVE_INFINITY }), {});
  assert.deepEqual(
    toOmpCaptureSampling({ temp: "0" as unknown as number }),
    {},
  );
});

test("absent or empty options yield an empty block", () => {
  assert.deepEqual(toOmpCaptureSampling(undefined), {});
  assert.deepEqual(toOmpCaptureSampling({}), {});
});

test("empty block sets no keys, so the caller's spread is a no-op", () => {
  const sampling = toOmpCaptureSampling(undefined);
  assert.equal("temperature" in sampling, false);
  assert.equal("reasoning" in sampling, false);
  assert.equal("disableReasoning" in sampling, false);
});
