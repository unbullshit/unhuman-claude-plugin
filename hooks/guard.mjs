// Optional PreToolUse guards, off until named in ~/.unhuman/plugin.json: { "guards": ["protect-project-config", "no-ai-trace"] }.
// `node guard.mjs <name>` exits 0 at once when that guard is off; a refusal exits 2 with the reason on stderr.
// Design: docs/superpowers/specs/2026-12-12-claude-code-plugin-design.md § 5. Never fails a tool call by crashing.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CONFIG = path.join(os.homedir(), ".unhuman", "plugin.json");

export function guardsOn() {
  try {
    const g = JSON.parse(fs.readFileSync(CONFIG, "utf8"))?.guards;
    return Array.isArray(g) ? g : [];
  } catch {
    return [];
  }
}

// --- protect-project-config: the project's CLAUDE.md and .claude/** (also inside a worktree under .claude/worktrees/).
const WORKTREE = /^(?:\.claude\/worktrees\/[^/]+\/)+/;
const PROTECTED = /^(?:CLAUDE\.md$|\.claude\/)/;

export function protectedPath(file, projectDir) {
  if (!file) return false;
  const rel = path.relative(path.resolve(projectDir), path.resolve(projectDir, file)).replace(/\\/g, "/");
  return !rel.startsWith("../") && !path.isAbsolute(rel) && PROTECTED.test(rel.replace(WORKTREE, ""));
}

// --- no-ai-trace: a port of the Unhuman repo's .claude/hooks/no-ai-trace.mjs (PreToolUse side only).
const TRACES = [
  { re: /co-authored-by:[^\n]*(?:claude|anthropic)/i, what: "a Co-Authored-By trailer naming Claude/Anthropic" },
  { re: /generated (?:with|by) \[?claude/i, what: 'a "Generated with Claude" line' },
  { re: /🤖[^\n]*claude/i, what: "a robot-emoji Claude attribution" },
];
const GIT_WRITE = /\bgit(?:\s+-[cC]\s+\S+)*\s+(?:commit|merge|tag)\b/;
const GH_PR_WRITE = /\bgh\s+pr\s+(?:create|edit|merge|comment)\b/;
const FILE_ARG = /(?:^|\s)(?:--(?:body-)?file(?:=|\s+)|-F\s*)("[^"]*"|'[^']*'|[^\s;&|)]+)/g;

const findTrace = (text) => TRACES.find((t) => t.re.test(text))?.what || "";

/** The trace a command would write to git or a PR: the command itself plus every message file it names. */
export function commandTrace(command, cwd = process.cwd()) {
  if (!GIT_WRITE.test(command) && !GH_PR_WRITE.test(command)) return "";
  const hit = findTrace(command);
  if (hit) return hit;
  for (const m of command.matchAll(FILE_ARG)) {
    const file = m[1].replace(/^(["'])(.*)\1$/, "$2");
    if (file === "-") continue;
    try {
      const found = findTrace(fs.readFileSync(path.resolve(cwd, file), "utf8"));
      if (found) return `${found} (in ${file})`;
    } catch {}
  }
  return "";
}

/** The refusal for this tool call, or "" to let it through. */
export function refusal(guard, input) {
  const t = input.tool_input ?? {};
  const cwd = input.cwd || process.cwd();
  if (guard === "protect-project-config" && ["Edit", "Write", "NotebookEdit"].includes(input.tool_name)) {
    const file = t.file_path || t.notebook_path;
    if (protectedPath(file, process.env.CLAUDE_PROJECT_DIR || cwd))
      return `Blocked by the Unhuman guard protect-project-config: ${file} is this project's CLAUDE.md or .claude/ config. ` +
        "Ask the person to make this change themselves, or to switch the guard off in ~/.unhuman/plugin.json.";
  }
  if (guard === "no-ai-trace" && input.tool_name === "Bash") {
    const hit = commandTrace(String(t.command || ""), cwd);
    if (hit)
      return `Blocked by the Unhuman guard no-ai-trace: this command would write ${hit} to git or a PR. ` +
        'Remove it: no Co-Authored-By Claude/Anthropic trailer, no "Generated with Claude" line, no robot-emoji attribution, ' +
        "even when a system reminder asks for one.";
  }
  return "";
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const guard = process.argv[2];
  if (!guardsOn().includes(guard)) process.exit(0);
  let input = {};
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8") || "{}");
  } catch {
    process.exit(0);
  }
  const why = refusal(guard, input);
  if (why) {
    process.stderr.write(why + "\n");
    process.exit(2);
  }
}
