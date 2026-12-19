// Run with `bun test ./test/wire-sampling.ts`. The real SDK imports Bun APIs.
import { test, expect } from "bun:test";
import { getBundledModel } from "@oh-my-pi/pi-catalog";
import { bindCompletion } from "../src/completion.ts";

const budget = "generationConfig.thinkingConfig.thinkingBudget";

test("completeSimple serializes capture sampling against loopback", async () => {
  const bodies: Record<string, any>[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      bodies.push(await request.json());
      const google = request.url.includes("streamGenerateContent");
      const chunk = google
        ? {
            candidates: [
              {
                content: { role: "model", parts: [{ text: "ok" }] },
                finishReason: "STOP",
              },
            ],
          }
        : {
            id: "test",
            choices: [
              {
                index: 0,
                delta: { role: "assistant", content: "ok" },
                finish_reason: "stop",
              },
            ],
          };
      return new Response(
        `data: ${JSON.stringify(chunk)}\n\n` +
          (google ? "" : "data: [DONE]\n\n"),
        { headers: { "content-type": "text/event-stream" } },
      );
    },
  });
  try {
    const flash = getBundledModel("google", "gemini-2.5-flash")!;
    const llama = getBundledModel("groq", "llama-3.3-70b-versatile")!;
    const oss = getBundledModel("groq", "openai/gpt-oss-120b")!;
    const entries = new Map<string, Record<string, unknown>>([
      [
        "google/gemini-2.5-flash",
        { [budget]: 512, "generationConfig.topP": 0.7 },
      ],
      ["groq/llama-3.3-70b-versatile", { temperature: 0.9, top_p: 0.8 }],
      ["groq/openai/gpt-oss-120b", { reasoning_effort: "high" }],
    ]);
    async function send(model: typeof flash | typeof llama, locked = false) {
      const binding = bindCompletion(
        {
          cwd: ".",
          model: { ...model, baseUrl: server.url.origin },
          modelRegistry: { resolver: () => "test-key", find: () => undefined },
          sessionManager: { getSessionId: () => "test" },
        },
        [],
        undefined,
        entries,
      )!;
      const result = await binding.generateText(
        "extract",
        AbortSignal.timeout(4000),
        locked ? { temp: 0, thinking: "off" } : undefined,
      );
      expect(result).toBe("ok");
      return bodies.at(-1)!;
    }
    expect((await send(flash, true)).generationConfig).toMatchObject({
      temperature: 0,
      topP: 0.7,
      thinkingConfig: { includeThoughts: false, thinkingBudget: 512 },
    });
    expect(await send(llama)).toMatchObject({ temperature: 0.9, top_p: 0.8 });
    expect(await send(llama, true)).toMatchObject({
      temperature: 0,
      top_p: 0.8,
    });
    expect((await send(oss)).reasoning_effort).toBe("high");
    expect((await send(oss, true)).reasoning_effort).not.toBe("high");
    const restricted = {
      ...llama,
      compat: { ...llama.compat, supportsSamplingParams: false },
    };
    expect(await send(restricted)).not.toHaveProperty("top_p");
    expect(bodies).toHaveLength(6);
  } finally {
    server.stop(true);
  }
});
