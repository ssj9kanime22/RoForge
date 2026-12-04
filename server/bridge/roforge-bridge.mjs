#!/usr/bin/env node
/**
 * RoForge Bridge — the local companion that connects your Roblox Studio
 * session to the RoForge web app.
 *
 * Why this exists: a hosted website cannot start or talk to a local stdio MCP
 * process by itself. This bridge runs on your machine, speaks MCP to Roblox
 * Studio, and long-polls RoForge for approved tool calls over HTTPS using a
 * short-lived bridge token. Nothing is exposed to the public internet.
 *
 * Requirements: Node.js 18+ (no npm install needed).
 *
 * Usage (macOS / Windows / Linux):
 *   ROFORGE_SERVER=https://your-app.example ROFORGE_TOKEN=rf_xxx \
 *   STUDIO_MCP_URL=http://127.0.0.1:PORT/mcp node roforge-bridge.mjs
 *
 *   # …or launch Studio's MCP server yourself over stdio:
 *   STUDIO_MCP_COMMAND="npx -y <studio-mcp-package>" node roforge-bridge.mjs
 *
 * Environment:
 *   ROFORGE_SERVER     Base URL of your RoForge deployment (required)
 *   ROFORGE_TOKEN      Bridge token from RoForge → Roblox Studio (required)
 *   STUDIO_MCP_URL     HTTP JSON-RPC endpoint of the Studio MCP server
 *   STUDIO_MCP_COMMAND Command that starts a stdio MCP server (alternative)
 *   STUDIO_MCP_ARGS    Space separated args for STUDIO_MCP_COMMAND
 *   BRIDGE_NAME        Label shown in RoForge (default: hostname)
 */

import os from 'node:os';
import { spawn } from 'node:child_process';

const SERVER = (process.env.ROFORGE_SERVER || '').replace(/\/+$/, '');
const TOKEN = process.env.ROFORGE_TOKEN || '';
const MCP_URL = process.env.STUDIO_MCP_URL || '';
const MCP_COMMAND = process.env.STUDIO_MCP_COMMAND || '';
const MCP_ARGS = (process.env.STUDIO_MCP_ARGS || '').split(' ').filter(Boolean);
const BRIDGE_NAME = process.env.BRIDGE_NAME || os.hostname();

if (!SERVER || !TOKEN) {
  console.error('\n[roforge-bridge] Missing configuration.');
  console.error('  Set ROFORGE_SERVER (e.g. https://roforge.example) and ROFORGE_TOKEN (from RoForge → Roblox Studio).\n');
  process.exit(1);
}
if (!MCP_URL && !MCP_COMMAND) {
  console.error('\n[roforge-bridge] No Studio MCP endpoint configured.');
  console.error('  Set STUDIO_MCP_URL to the local MCP endpoint Studio shows in Manage MCP Servers,');
  console.error('  or STUDIO_MCP_COMMAND to a command that starts an MCP server over stdio.\n');
  process.exit(1);
}

const log = (...args) => console.log('[roforge-bridge]', ...args);

/* ------------------------------------------------------------------ */
/* MCP transport: HTTP JSON-RPC or stdio JSON-RPC                      */
/* ------------------------------------------------------------------ */

let rpcId = 0;
const pending = new Map();

function parseSse(text) {
  const line = text
    .split(/\r?\n/)
    .filter((l) => l.startsWith('data:'))
    .map((l) => l.slice(5).trim())
    .join('');
  return line ? JSON.parse(line) : null;
}

async function httpRpc(method, params) {
  const id = ++rpcId;
  const res = await fetch(MCP_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Studio MCP HTTP ${res.status}: ${text.slice(0, 300)}`);
  const type = res.headers.get('content-type') || '';
  const payload = type.includes('event-stream') ? parseSse(text) : JSON.parse(text || '{}');
  if (payload?.error) throw new Error(payload.error.message || JSON.stringify(payload.error));
  return payload?.result ?? null;
}

let child = null;
let stdioReady = null;

function startStdio() {
  child = spawn(MCP_COMMAND, MCP_ARGS, { stdio: ['pipe', 'pipe', 'pipe'], shell: process.platform === 'win32' });
  let buffer = '';
  child.stdout.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    let index;
    while ((index = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      const waiter = pending.get(msg.id);
      if (waiter) {
        pending.delete(msg.id);
        if (msg.error) waiter.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else waiter.resolve(msg.result ?? null);
      }
    }
  });
  child.stderr.on('data', (d) => {
    const text = d.toString().trim();
    if (text) console.error('[studio-mcp]', text.slice(0, 400));
  });
  child.on('exit', (code) => {
    log(`Studio MCP process exited (${code}). Reconnecting in 5s…`);
    child = null;
    stdioReady = null;
    setTimeout(() => {
      try {
        startStdio();
      } catch (err) {
        console.error('[roforge-bridge] restart failed:', err.message);
      }
    }, 5000);
  });
}

function stdioRpc(method, params) {
  if (!child) startStdio();
  const id = ++rpcId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Studio MCP did not answer ${method} in 60s`));
    }, 60000);
    pending.set(id, {
      resolve: (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      reject: (e) => {
        clearTimeout(timer);
        reject(e);
      },
    });
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  });
}

const rpc = (method, params) => (MCP_URL ? httpRpc(method, params) : stdioRpc(method, params));

async function initialize() {
  const result = await rpc('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: { tools: {} },
    clientInfo: { name: 'roforge-bridge', version: '1.0.0' },
  });
  try {
    if (!MCP_URL && child) child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
  } catch {
    /* optional */
  }
  return result;
}

async function listTools() {
  const out = [];
  let cursor;
  for (let page = 0; page < 10; page += 1) {
    const result = await rpc('tools/list', cursor ? { cursor } : {});
    const tools = result?.tools || [];
    for (const t of tools) {
      out.push({
        name: t.name,
        description: t.description || '',
        inputSchema: t.inputSchema || { type: 'object', properties: {} },
      });
    }
    cursor = result?.nextCursor;
    if (!cursor) break;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* RoForge HTTP helpers                                                */
/* ------------------------------------------------------------------ */

async function api(path, body, method = 'POST') {
  const res = await fetch(`${SERVER}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify({ ...body, token: TOKEN }) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON */
  }
  if (res.status === 401) {
    console.error('\n[roforge-bridge] The bridge token is invalid or expired.');
    console.error('  Create a new token in RoForge → Roblox Studio and restart the bridge.\n');
    process.exit(2);
  }
  if (!res.ok) throw new Error(`${path} → HTTP ${res.status} ${json?.error || text.slice(0, 200)}`);
  return json;
}

async function queue() {
  const res = await fetch(`${SERVER}/api/studio/bridge/queue?token=${encodeURIComponent(TOKEN)}&wait=20000`, {
    headers: { Accept: 'application/json' },
  });
  if (res.status === 401) {
    console.error('\n[roforge-bridge] The bridge token is invalid or expired. Create a new one in RoForge.\n');
    process.exit(2);
  }
  if (!res.ok) throw new Error(`queue → HTTP ${res.status}`);
  return res.json();
}

/* ------------------------------------------------------------------ */
/* Main loop                                                           */
/* ------------------------------------------------------------------ */

async function heartbeat(tools, extra = {}) {
  await api('/api/studio/bridge/heartbeat', {
    name: BRIDGE_NAME,
    platform: process.platform,
    tools,
    studioEndpoint: MCP_URL || `stdio:${MCP_COMMAND}`,
    instances: [{ name: BRIDGE_NAME, platform: process.platform }],
    ...extra,
  });
}

async function main() {
  log(`RoForge server: ${SERVER}`);
  log(`Studio transport: ${MCP_URL ? `HTTP ${MCP_URL}` : `stdio "${MCP_COMMAND} ${MCP_ARGS.join(' ')}"`}`);

  const init = await initialize();
  log(`MCP initialised (${init?.serverInfo?.name || 'studio'} ${init?.serverInfo?.version || ''})`.trim());

  let tools = await listTools();
  log(`${tools.length} Studio tools discovered: ${tools.map((t) => t.name).join(', ') || 'none'}`);

  await api('/api/studio/bridge/register', {
    name: BRIDGE_NAME,
    platform: process.platform,
    tools,
    studioEndpoint: MCP_URL || `stdio:${MCP_COMMAND}`,
    instances: [{ name: BRIDGE_NAME, platform: process.platform }],
    studioVersion: init?.serverInfo?.version || null,
    projectName: init?.serverInfo?.name || null,
  });
  log('Registered with RoForge. Waiting for tool calls…');

  let lastRefresh = Date.now();
  let running = true;

  const shutdown = () => {
    running = false;
    if (child) child.kill();
    log('Bridge stopped.');
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  while (running) {
    try {
      const { calls } = await queue();
      for (const call of calls || []) {
        log(`→ ${call.name}`);
        try {
          const result = await rpc('tools/call', { name: call.name, arguments: call.args || {} });
          await api('/api/studio/bridge/result', { callId: call.id, result });
          const text = (result?.content || [])
            .filter((c) => c.type === 'text')
            .map((c) => c.text)
            .join('\n')
            .slice(0, 200);
          log(`✓ ${call.name}${text ? ` — ${text.replace(/\s+/g, ' ')}` : ''}`);
        } catch (err) {
          await api('/api/studio/bridge/result', { callId: call.id, error: err.message });
          log(`✗ ${call.name}: ${err.message}`);
        }
      }
      if (Date.now() - lastRefresh > 60000) {
        lastRefresh = Date.now();
        try {
          tools = await listTools();
          await heartbeat(tools);
        } catch (err) {
          await api('/api/studio/bridge/error', { error: err.message }).catch(() => {});
        }
      }
    } catch (err) {
      console.error('[roforge-bridge]', err.message);
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
}

main().catch((err) => {
  console.error('\n[roforge-bridge] Fatal:', err.message);
  console.error('Check that Roblox Studio is open with a place loaded and that the MCP endpoint is correct.\n');
  process.exit(1);
});
