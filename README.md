# Memory for oh-my-pi (ocsi-oh-my-pi)

Adds 14 memory tools, relevant context and automatic capture to oh-my-pi.

## Install

Use oh-my-pi 19.2.1 on Bun ≥1.4.4. The adapter declares Node.js ≥22.19.0.

```sh
omp plugin install ocsi-oh-my-pi
```

Restart oh-my-pi. The adapter pins [the memory engine](https://github.com/abogartz/opencode-self-improvement)
to `opencode-self-improvement@0.55.1`. For upstream Pi, use [ocsi-pi](https://github.com/abogartz/ocsi-pi).

**Auto-capture is enabled by default in interactive/RPC sessions.** It makes an
additional call to your selected model using conversation text after a
best-effort credential scrub; thinking blocks and raw tool results are excluded.
Normal provider charges apply. In print/JSON mode, oh-my-pi 19.2.1 cannot
honor the default request deadline and records a refusal before generation.

## Share an existing OpenCode store

Set `OPENCODE_MEMORY_DIR` to the same absolute directory in both launch
environments and start both harnesses in the same project directory. Use your
existing store path to retain its memories; the setting selects a store, it
does not copy or migrate one.

## Verify it

Run `/memory-report` to check status and per-harness statistics (`/memory`
belongs to oh-my-pi's built-in memory backend). `/repo-init` derives
build/test command memories. Have the session read a project file, save a
verified fact with `memory_remember`, and recall it in a fresh session with
`memory_recall`. Capture is selective — cooldowns, duplicate facts, and the
write gates can produce no new memory.

## Configure or disable auto-capture

Create `oh-my-pi.json` in the memory directory and restart oh-my-pi after
editing:

```json
{
  "autoCapture": false,
  "injectBudget": 1200
}
```

Set `OMP_MEMORY_CONFIG` to an absolute JSON file path to use a different
location. To retain turn-end capture but disable capture during compaction,
set `"captureOnCompact": false`. Option types are validated at startup; see
the engine's
[shared options reference](https://github.com/abogartz/opencode-self-improvement/blob/main/docs/reference/options.md).

## Limits and removal

Capture uses the host SDK's default output budget. The shared request deadline
is 60 seconds, configurable with `"captureRequestTimeoutMs": 60000`; on exit
unfinished requests are aborted and recorded as `host_shutdown`.
`/memory-report` shows terminal reasons.

```sh
omp plugin uninstall ocsi-oh-my-pi
```

Uninstalling leaves your memory store intact.

## Working on the plugin

See [development notes](https://github.com/abogartz/ocsi-oh-my-pi/blob/main/DEVELOPMENT.md#working-on-the-plugin) for local installation,
testing and release records.
