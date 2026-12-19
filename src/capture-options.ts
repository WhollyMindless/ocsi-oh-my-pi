import type { Model, SimpleStreamOptions } from "@oh-my-pi/pi-ai";

type Fields = Record<string, unknown>;
export type CaptureOptions = ReadonlyMap<string, Fields>;

function object(value: unknown): value is Fields {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Parse once at setup. Keep valid siblings and never log configuration values. */
export function parseCaptureOptions(raw: unknown): CaptureOptions {
  const entries = new Map<string, Fields>();
  if (raw === undefined) return entries;
  let invalid = !object(raw);
  for (const [ref, fields] of Object.entries(object(raw) ? raw : {})) {
    const slash = ref.indexOf("/");
    if (
      slash < 1 ||
      !ref.slice(0, slash).trim() ||
      !ref.slice(slash + 1).trim() ||
      !object(fields)
    ) {
      invalid = true;
      continue;
    }
    if (Object.keys(fields).length) entries.set(ref, fields);
  }
  if (invalid)
    console.warn(
      "[ocsi-oh-my-pi] captureOptions: expected provider/id keys with sampling objects. Ignored malformed entries.",
    );
  return entries;
}

function withBudget(config: unknown, budget: number) {
  if (!object(config)) return;
  const thinking = object(config.thinkingConfig) ? config.thinkingConfig : {};
  if (thinking.thinkingLevel !== undefined) return;
  return {
    ...config,
    thinkingConfig: { ...thinking, thinkingBudget: budget },
  };
}

// The SDK has no SimpleStreamOptions field for an absolute Gemini budget.
// Its CLI builds a wire envelope, while Generative AI and Vertex serialize
// config as generationConfig after calling onPayload.
function googleBudget(
  model: Model,
  budget: number,
): SimpleStreamOptions["onPayload"] {
  return (payload, routed = model) => {
    if (
      !object(payload) ||
      routed.provider !== model.provider ||
      routed.id !== model.id
    )
      return;
    if (routed.api === "google-gemini-cli") {
      const request = payload.request;
      if (!object(request)) return;
      const generationConfig = withBudget(request.generationConfig, budget);
      if (generationConfig)
        return { ...payload, request: { ...request, generationConfig } };
    } else if (
      routed.api === "google-generative-ai" ||
      routed.api === "google-vertex"
    ) {
      const config = withBudget(payload.config, budget);
      if (config) return { ...payload, config };
    }
  };
}

/** Use native sampling options so the SDK can still enforce model restrictions. */
export function modelSampling(
  model: Model,
  fields: Fields | undefined,
  lock: Partial<SimpleStreamOptions>,
): Partial<SimpleStreamOptions> {
  if (!fields) return {};
  const sampling: Partial<SimpleStreamOptions> = {};
  switch (model.api) {
    case "google-generative-ai":
    case "google-vertex":
    case "google-gemini-cli": {
      for (const key of [
        "temperature",
        "topP",
        "topK",
        "presencePenalty",
      ] as const) {
        const value = fields[`generationConfig.${key}`];
        if (typeof value === "number" && Number.isFinite(value))
          sampling[key] = value;
      }
      const budget = fields["generationConfig.thinkingConfig.thinkingBudget"];
      if (
        typeof budget === "number" &&
        Number.isSafeInteger(budget) &&
        budget >= -1 &&
        model.reasoning &&
        model.thinking?.mode === "budget" &&
        !(
          budget === 0 &&
          model.thinking.requiresEffort &&
          !model.thinking.suppressWhenOff
        )
      )
        sampling.onPayload = googleBudget(model, budget);
      break;
    }
    case "openai-completions":
    case "openai-responses":
    case "azure-openai-responses":
    case "openrouter":
    case "anthropic-messages": {
      const keys = {
        temperature: "temperature",
        top_p: "topP",
        top_k: "topK",
        min_p: "minP",
        frequency_penalty: "frequencyPenalty",
        presence_penalty: "presencePenalty",
        repetition_penalty: "repetitionPenalty",
      } as const;
      for (const [key, name] of Object.entries(keys)) {
        const value = fields[key];
        if (typeof value === "number" && Number.isFinite(value))
          sampling[name] = value;
      }
      // Let the SDK choose the provider's effort encoding. Never pair
      // disableReasoning with a competing per-model effort.
      if (
        model.api === "openai-completions" &&
        !lock.reasoning &&
        !lock.disableReasoning &&
        model.reasoning
      ) {
        const effort = fields.reasoning_effort;
        if (effort === "none") sampling.disableReasoning = true;
        else if (typeof effort === "string") {
          const level = model.thinking?.efforts.find((item) => item === effort);
          if (level) sampling.reasoning = level;
        }
      }
      break;
    }
  }
  return sampling;
}
