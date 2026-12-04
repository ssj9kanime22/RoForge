/**
 * RoForge Studio bridge hub.
 *
 * Architecture (real, no fake connection states):
 *   Browser ──POST /api/studio/call──▶ this hub ──long-poll queue──▶ local RoForge Bridge
 *                                                                          │
 *                                                                          ▼
 *                                                            Roblox Studio MCP server
 *
 * The bridge is a small Node program the user runs on their machine
 * (downloadable from the Roblox Studio page). It authenticates with a
 * short-lived bridge token, reports the tools discovered from the Studio MCP
 * server, and executes calls on request. "Connected" is only reported after a
 * bridge has authenticated, polled, and returned a successful tool result.
 */

import crypto from 'node:crypto';
import { db } from '../db.js';

const BRIDGE_TTL_DAYS = 7;
const ONLINE_WINDOW_MS = 45000;

const waiters = new Set(); // { tokenId, resolve, timer }
const pendingCalls = new Map(); // callId -> { resolve, reject, timer, userId }

const hash = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

export function createBridgeToken(userId) {
  const token = `rf_${crypto.randomBytes(24).toString('hex')}`;
  const record = {
    id: db.id('bridge'),
    userId,
    tokenHash: hash(token),
    createdAt: Date.now(),
    expiresAt: Date.now() + BRIDGE_TTL_DAYS * 24 * 60 * 60 * 1000,
    lastSeen: 0,
    sessionId: null,
    tools: [],
    instances: [],
    projectName: null,
    placeId: null,
    studioVersion: null,
    lastError: null,
    verifiedAt: 0,
  };
  db.insert('bridgeTokens', record);
  return { token, record };
}

export function bridgeTokensFor(userId) {
  return db.filter('bridgeTokens', (t) => t.userId === userId && t.expiresAt > Date.now());
}

export function findTokenBySecret(token) {
  if (!token) return null;
  const h = hash(token);
  const record = db.find('bridgeTokens', (t) => t.tokenHash === h && t.expiresAt > Date.now());
  return record || null;
}

export function touchToken(record) {
  record.lastSeen = Date.now();
  db.save();
}

export function registerBridge(record, payload = {}) {
  record.sessionId = record.sessionId || db.id('session');
  record.tools = Array.isArray(payload.tools) ? payload.tools.slice(0, 200) : record.tools || [];
  record.instances = Array.isArray(payload.instances) ? payload.instances.slice(0, 20) : record.instances || [];
  record.projectName = payload.projectName ?? record.projectName ?? null;
  record.placeId = payload.placeId ?? record.placeId ?? null;
  record.studioVersion = payload.studioVersion ?? record.studioVersion ?? null;
  record.studioEndpoint = payload.studioEndpoint || record.studioEndpoint || null;
  record.lastError = null;
  touchToken(record);
  return record.sessionId;
}

export function isOnline(record) {
  return Boolean(record && record.sessionId && Date.now() - (record.lastSeen || 0) < ONLINE_WINDOW_MS);
}

export function statusFor(userId) {
  const tokens = bridgeTokensFor(userId);
  const online = tokens.find((t) => isOnline(t)) || null;
  const latest = online || tokens.sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0))[0] || null;
  if (!latest) {
    return {
      connected: false,
      hasToken: false,
      bridgeOnline: false,
      tools: [],
      instances: [],
      lastError: null,
    };
  }
  const connected = isOnline(latest) && latest.tools.length > 0;
  return {
    connected,
    hasToken: true,
    bridgeOnline: isOnline(latest),
    tokenId: latest.id,
    instanceName: latest.instances?.[0]?.name || latest.studioEndpoint || null,
    instances: latest.instances || [],
    projectName: latest.projectName,
    placeId: latest.placeId,
    studioVersion: latest.studioVersion,
    studioEndpoint: latest.studioEndpoint || null,
    lastSeen: latest.lastSeen || 0,
    lastSeenText: latest.lastSeen ? new Date(latest.lastSeen).toLocaleString() : 'never',
    lastError: latest.lastError || null,
    tools: connected ? latest.tools : [],
  };
}

export function revokeBridgeTokens(userId) {
  db.remove('bridgeTokens', (t) => t.userId === userId);
}

/* ------------------------------------------------------------------ */
/* Tool call relay                                                     */
/* ------------------------------------------------------------------ */

const DESTRUCTIVE = /(delete|destroy|remove|overwrite|clear|wipe|truncate|replace_all)/i;

export function requiresApproval(name = '') {
  return DESTRUCTIVE.test(name);
}

export function toolDefinitions(userId) {
  const tokens = bridgeTokensFor(userId);
  const record = tokens.find((t) => isOnline(t));
  if (!record || !record.tools?.length) return [];
  return record.tools.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: (t.description || `Roblox Studio tool ${t.name}`).slice(0, 900),
      parameters: t.inputSchema && typeof t.inputSchema === 'object' ? t.inputSchema : { type: 'object', properties: {} },
    },
  }));
}

function wakeWaiters(tokenId) {
  for (const w of Array.from(waiters)) {
    if (w.tokenId === tokenId) {
      waiters.delete(w);
      clearTimeout(w.timer);
      w.resolve();
    }
  }
}

export function queueForBridge(record, waitMs = 20000) {
  const take = () => {
    const queued = db
      .filter('studioCalls', (c) => c.tokenId === record.id && c.status === 'queued')
      .sort((a, b) => a.createdAt - b.createdAt);
    queued.forEach((c) => {
      c.status = 'sent';
      c.sentAt = Date.now();
    });
    if (queued.length) db.save();
    return queued.map((c) => ({ id: c.id, name: c.name, args: c.args, createdAt: c.createdAt }));
  };

  const immediate = take();
  if (immediate.length) return Promise.resolve(immediate);

  return new Promise((resolve) => {
    const waiter = {
      tokenId: record.id,
      resolve: () => resolve(take()),
      timer: setTimeout(() => {
        waiters.delete(waiter);
        resolve([]);
      }, waitMs),
    };
    waiters.add(waiter);
  });
}

export function submitResult(record, callId, payload = {}) {
  const call = db.find('studioCalls', (c) => c.id === callId && c.tokenId === record.id);
  if (!call) return false;
  call.status = payload.error ? 'error' : 'done';
  call.result = payload.result ?? null;
  call.error = payload.error || null;
  call.completedAt = Date.now();
  record.lastSeen = Date.now();
  db.save();
  const waiter = pendingCalls.get(callId);
  if (waiter) {
    clearTimeout(waiter.timer);
    pendingCalls.delete(callId);
    waiter.resolve(call);
  }
  return true;
}

export function callTool({ userId, name, args = {}, timeoutMs = 90000, autoApprove = true, conversationId = null }) {
  const tokens = bridgeTokensFor(userId);
  const record = tokens.find((t) => isOnline(t));
  if (!record) {
    return Promise.resolve({
      status: 'offline',
      error: 'The RoForge Bridge is not connected, so nothing was sent to Roblox Studio.',
    });
  }
  const call = {
    id: db.id('call'),
    tokenId: record.id,
    userId,
    conversationId,
    name,
    args,
    status: requiresApproval(name) && !autoApprove ? 'pending_approval' : 'queued',
    createdAt: Date.now(),
  };
  db.insert('studioCalls', call);
  wakeWaiters(record.id);
  if (call.status === 'pending_approval') {
    return Promise.resolve({ status: 'pending_approval', callId: call.id });
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingCalls.delete(call.id);
      call.status = 'timeout';
      call.error = 'Roblox Studio did not answer in time. Check that the place is open and the bridge is running.';
      db.save();
      resolve({ status: 'timeout', error: call.error, callId: call.id });
    }, timeoutMs);
    pendingCalls.set(call.id, { resolve, timer });
  });
}

export function approveCall({ userId, callId }) {
  const call = db.find('studioCalls', (c) => c.id === callId && c.userId === userId);
  if (!call) return null;
  if (call.status !== 'pending_approval') return call;
  call.status = 'queued';
  call.approvedAt = Date.now();
  db.save();
  wakeWaiters(call.tokenId);
  return call;
}

export function denyCall({ userId, callId }) {
  const call = db.find('studioCalls', (c) => c.id === callId && c.userId === userId);
  if (!call) return null;
  call.status = 'denied';
  call.completedAt = Date.now();
  db.save();
  return call;
}

export function recentCalls(userId, limit = 40) {
  return db
    .filter('studioCalls', (c) => c.userId === userId)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
}

export function pendingApprovals(userId) {
  return db.filter('studioCalls', (c) => c.userId === userId && c.status === 'pending_approval');
}
