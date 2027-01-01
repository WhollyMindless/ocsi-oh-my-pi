import type { ObservedToolResult } from "opencode-self-improvement/host";
export type PiContent =
  | { type: "text"; text: string }
  | { type: "image"; data: string; mimeType: string };

export function textContent(content: unknown): string {
  if (!Array.isArray(content)) return "";
  return content
    .filter((part) => part?.type === "text" && typeof part.text === "string")
    .map((part) => part.text)
    .join("\n");
}

/** Return replacement content without changing the event or losing image blocks. */
export function appendPull(
  content: readonly PiContent[],
  before: string,
  after: string,
): PiContent[] | undefined {
  if (!after.startsWith(before)) return undefined;
  const suffix = after.slice(before.length);
  if (!suffix) return undefined;
  const next = [...content];
  for (let i = next.length - 1; i >= 0; i--) {
    const part = next[i]!;
    if (part.type === "text") {
      next[i] = { ...part, text: part.text + suffix };
      return next;
    }
  }
  next.push({ type: "text", text: suffix });
  return next;
}

/** Context-stage observations; later context or provider hooks remain opaque. */
export function observedToolResults(
  messages: readonly unknown[],
): ObservedToolResult[] {
  const results: ObservedToolResult[] = [];
  for (const message of messages) {
    if (!message || typeof message !== "object") continue;
    const msg = message as Record<string, unknown>;
    if (
      msg.role !== "toolResult" ||
      typeof msg.toolCallId !== "string" ||
      typeof msg.toolName !== "string"
    )
      continue;
    results.push({
      callID: msg.toolCallId,
      tool: msg.toolName,
      text: textContent(msg.content),
    });
  }
  return results;
}

// OMP keeps selectors in input.path, but reports the file it actually read
// separately. Core treats a drive-qualified read as one literal file key.
// Only use the host's own prefix, never guess a filename from the suffix.
export function readArgs(
  input: Record<string, unknown>,
  metadata: Record<string, unknown>,
): Record<string, unknown> {
  const path = input?.path;
  if (typeof path !== "string" || !/^[a-z]:[\\/]/i.test(path)) return input;
  const meta = metadata.meta as
    | { source?: { type?: unknown; value?: unknown } }
    | undefined;
  const source = meta?.source;
  if (
    source?.type !== "path" ||
    typeof source.value !== "string" ||
    source.value.length <= 3 ||
    !path.startsWith(source.value + ":")
  )
    return input;
  // The host already validated the bounds. Require a complete line selector
  // so other colon suffixes (including numeric filename prefixes) stay intact.
  const lines = path.slice(source.value.length + 1).replace(/^raw:|:raw$/i, "");
  const range = /^(?:-\d+|L?\d+(?:(?:-|\.\.)(?:L?\d+)?|\+L?\d+)?)$/i;
  if (!lines.split(",").every((part) => range.test(part))) return input;
  return { ...input, path: source.value };
}
