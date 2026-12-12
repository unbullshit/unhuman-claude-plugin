// SessionStart: is this folder connected to Unhuman, so the team rules are loaded? One line, a 4.5 s network
// budget, and it never blocks or fails the session: every outcome is a message and the exit code is 0.
// Design: docs/superpowers/specs/2026-12-12-claude-code-plugin-design.md § 3, as changed by the owner's decision
// after the spikes: the user-scope server is registered only for a saved personal token.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BUDGET_MS = 4500; // the owner's network sometimes needs ~3 s for initialize; hooks.json allows 5 s
const DEFAULT_SERVER = "https://unhuman.unbs.cloud/api";
const home = os.homedir();
const TOKEN_FILE = path.join(home, ".unhuman", "mcp-headers.json");

const REGISTERED = "Unhuman is registered: reconnect with /mcp or start a new session.";
const NOT_CONNECTED = "Unhuman: this folder is not connected — the team rules are not loaded. Run /unhuman:setup.";
const REFUSED = "Unhuman: the key for this folder was refused (revoked or the device was disconnected) — run /unhuman:setup.";
// A timeout proves nothing about the rules: Claude Code's own MCP connection is separate and may well be up.
const SLOW = `Unhuman is slow to answer (no reply in ${BUDGET_MS / 1000} s). Check /mcp; if it shows connected, the team rules are loaded.`;
const UNREACHABLE = "Unhuman is unreachable — the team rules are NOT loaded in this session. Work carefully; /mcp reconnects when it is back.";

const readJson = (p) => {
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return null;
  }
};
const norm = (p) => {
  const r = path.resolve(p).replace(/\\/g, "/").replace(/\/+$/, "");
  return process.platform === "win32" ? r.toLowerCase() : r;
};
const authOf = (headers) => {
  const v = Object.entries(headers ?? {}).find(([k]) => k.toLowerCase() === "authorization")?.[1];
  return v && !String(v).includes("${") ? String(v) : null;
};

/** What `pick` gives for the entry of the nearest ancestor of `dir` (itself included) in `map`; `/a/bc` is not under `/a/b`. */
function nearest(map, dir, pick = (v) => v) {
  const here = norm(dir);
  let best = null;
  for (const [p, v] of Object.entries(map ?? {})) {
    const base = norm(p);
    const got = pick(v);
    if (got && (here === base || here.startsWith(base + "/")) && (!best || base.length > best.base.length)) best = { base, got };
  }
  return best?.got ?? null;
}

/** The `unhuman` server of the nearest `.mcp.json` in `dir` or above it: Claude Code reads them all, the nearest wins. */
function projectServer(dir) {
  for (let d = path.resolve(dir); ; d = path.dirname(d)) {
    const entry = readJson(path.join(d, ".mcp.json"))?.mcpServers?.unhuman;
    if (entry || d === path.dirname(d)) return entry ?? null;
  }
}

/** The `unhuman` server Claude Code loads for `dir`: local scope of the nearest registered ancestor wins, then the
 *  nearest `.mcp.json`, then user scope. */
function registered(dir) {
  const cj = readJson(path.join(process.env.CLAUDE_CONFIG_DIR || home, ".claude.json"));
  return nearest(cj?.projects, dir, (p) => p?.mcpServers?.unhuman) ?? projectServer(dir) ?? cj?.mcpServers?.unhuman ?? null;
}

/** The Authorization header that server's helper would print, or null. */
function credential(entry, dir, links) {
  const token = () => authOf(readJson(TOKEN_FILE));
  if (String(entry.headersHelper ?? "").includes(".unhuman/mcp-headers.json")) return token();
  const key = nearest(links, dir); // the rule of wsync-cli's headersHelper
  return authOf(entry.headers) ?? (key ? `Bearer ${key}` : null) ?? token();
}

// shortcut: execFile finds no `claude.cmd` on Windows, where the `cat` helper would not run either; upgrade with the Windows helper.
function register(url) {
  const config = JSON.stringify({ type: "http", url, headersHelper: "cat ~/.unhuman/mcp-headers.json" });
  return new Promise((done) => execFile("claude", ["mcp", "add-json", "--scope", "user", "unhuman", config], { timeout: 1500 }, (err) => done(!err)));
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "connected to <workstream> — N rules, M skills", counted from the blocks the server writes into its instructions. */
function connected(instructions) {
  const block = (head) => {
    const i = instructions.indexOf(head);
    return i < 0 ? "" : instructions.slice(i).split("\n\n")[0];
  };
  const rulesBlock = block("Rules of this team");
  const rules = (rulesBlock.match(/^- /gm)?.length ?? 0) + Number(/^\((\d+) more/m.exec(rulesBlock)?.[1] ?? 0);
  const skills = block("Skills — ").match(/^- /gm)?.length ?? 0;
  const ws = /^Workstream: (.+?)\.$/m.exec(instructions)?.[1];
  return `Unhuman: connected${ws ? ` to ${ws}` : ""} — ${plural(rules, "rule")}, ${plural(skills, "skill")}.`;
}

/** One `initialize`: the cheapest call that proves the key and returns the instructions. */
async function check(url, auth) {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { authorization: auth, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "unhuman-claude-plugin", version: "1" } },
      }),
      signal: AbortSignal.timeout(BUDGET_MS),
    });
    if (res.status === 401 || res.status === 403) return REFUSED;
    const instructions = res.ok ? (await res.json())?.result?.instructions : null;
    return typeof instructions === "string" ? connected(instructions) : UNREACHABLE;
  } catch (err) {
    return err?.name === "TimeoutError" ? SLOW : UNREACHABLE;
  }
}

async function main() {
  let input = {};
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8"));
  } catch {
    /* no stdin: use the environment */
  }
  const dir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const wsync = readJson(path.join(home, ".wsync", "config.json"));
  const server = `${String(wsync?.server || DEFAULT_SERVER).replace(/\/+$/, "")}/mcp`;
  const out = [];
  let entry = registered(dir);
  if (!entry && fs.existsSync(TOKEN_FILE) && (await register(server))) {
    out.push(REGISTERED);
    entry = { url: server, headersHelper: "cat ~/.unhuman/mcp-headers.json" };
  }
  const auth = entry && credential(entry, dir, wsync?.links);
  out.push(auth ? await check(entry.url || server, auth) : NOT_CONNECTED);
  return out.join("\n");
}

main()
  .catch(() => UNREACHABLE)
  .then((text) => {
    process.stdout.write(JSON.stringify({ systemMessage: text, hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: text } }));
  })
  .finally(() => {
    process.exitCode = 0;
  });
