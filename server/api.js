import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { db, writeAssetFile, readAssetFile, deleteAssetFile, dataUrlToBuffer, extForMime } from './db.js';
import {
  requireAuth,
  publicUser,
  hashPassword,
  verifyPassword,
  createSession,
  sessionCookie,
  clearCookie,
  validateCredentials,
} from './auth.js';
import * as providers from './providers.js';
import { buildModel, validateModel, toObj, toGlb, toRbxmx, toLuau as modelToLuau, detectBuilder } from './lib/meshgen.js';
import {
  node as uiNode,
  normalizeLayout,
  wrapInScreenGui,
  toLuau as uiToLuau,
  toRbxmx as uiToRbxmx,
  countNodes,
  GUI_CLASSES,
  UI_TEMPLATES,
} from './lib/uigen.js';
import {
  presetAnimation,
  normalizeAnimation,
  animationToLuau,
  animationToKeyframeSequence,
  animationToJson,
  ANIMATION_PRESETS,
} from './lib/animgen.js';
import {
  templateCatalog,
  buildModelTemplate,
  buildUiTemplate,
  buildAnimationTemplate,
  buildGameTemplate,
} from './lib/templates.js';
import { selectSkills, skillCatalog } from './lib/skills.js';
import { buildSystemPrompt, buildProviderMessages, conversationTitle } from './lib/chat.js';
import * as studio from './lib/studio.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const router = express.Router();

const now = () => Date.now();
const str = (v, max = 500) => String(v ?? '').slice(0, max);

/* ------------------------------------------------------------------ */
/* Asset helpers                                                       */
/* ------------------------------------------------------------------ */

function createAsset(user, opts) {
  const {
    projectId = null,
    name = 'Untitled',
    category = 'file',
    kind = 'file',
    mime = 'application/octet-stream',
    buffer = null,
    data = null,
    meta = {},
    width = null,
    height = null,
    ext = null,
  } = opts;
  const id = db.id('asset');
  let filename = null;
  if (buffer) filename = writeAssetFile(id, buffer, ext || extForMime(mime, '.bin'));
  const asset = {
    id,
    userId: user.id,
    projectId,
    name: str(name, 140) || 'Untitled',
    category,
    kind,
    mime,
    filename,
    width,
    height,
    data,
    meta,
    favorite: false,
    folder: '',
    createdAt: now(),
    updatedAt: now(),
  };
  db.insert('assets', asset);
  if (projectId) {
    const project = db.find('projects', (p) => p.id === projectId && p.userId === user.id);
    if (project) {
      project.updatedAt = now();
      db.save();
    }
  }
  return asset;
}

function assetLite(a) {
  return {
    id: a.id,
    name: a.name,
    category: a.category,
    kind: a.kind,
    mime: a.mime,
    width: a.width,
    height: a.height,
    projectId: a.projectId,
    favorite: a.favorite,
    folder: a.folder,
    createdAt: a.createdAt,
    meta: a.meta || {},
    hasFile: Boolean(a.filename),
    url: a.filename ? `/api/assets/${a.id}/file` : null,
    downloadUrl: `/api/assets/${a.id}/download`,
  };
}

function assetFull(a) {
  return { ...assetLite(a), data: a.data ?? null };
}

function ownedProject(user, projectId) {
  if (!projectId) return null;
  return db.find('projects', (p) => p.id === projectId && p.userId === user.id) || null;
}

function ownedAsset(user, assetId) {
  return db.find('assets', (a) => a.id === assetId && a.userId === user.id) || null;
}

function pngSize(buf) {
  try {
    if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let i = 2;
      while (i < buf.length - 9) {
        if (buf[i] !== 0xff) {
          i += 1;
          continue;
        }
        const marker = buf[i + 1];
        const len = buf.readUInt16BE(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        }
        i += 2 + len;
      }
    }
  } catch {
    /* ignore */
  }
  return null;
}

function extractJson(text) {
  const raw = String(text || '');
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  const candidate = fenced ? fenced[1] : raw;
  const start = candidate.search(/[[{]/);
  if (start === -1) throw new Error('The AI reply did not contain JSON.');
  const slice = candidate.slice(start);
  for (let end = slice.length; end > 1; end -= 1) {
    const part = slice.slice(0, end).trim();
    try {
      return JSON.parse(part);
    } catch {
      /* keep shrinking */
    }
  }
  throw new Error('The AI reply contained malformed JSON.');
}

function extractCode(text, lang = 'lua') {
  const raw = String(text || '');
  const re = new RegExp('```' + lang + '\\s*([\\s\\S]*?)```', 'i');
  const match = re.exec(raw) || /```\w*\s*([\s\S]*?)```/.exec(raw);
  return match ? match[1].trim() : raw.trim();
}

const slug = (name, fallback = 'roforge') =>
  (String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || fallback).slice(0, 48);

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

router.post('/auth/register', (req, res) => {
  const email = str(req.body?.email, 200).trim().toLowerCase();
  const password = String(req.body?.password || '');
  const name = str(req.body?.name, 80).trim() || email.split('@')[0] || 'Developer';
  const invalid = validateCredentials(email, password);
  if (invalid) return res.status(400).json({ error: invalid });
  if (db.find('users', (u) => u.email === email)) {
    return res.status(409).json({ error: 'An account with that email already exists.' });
  }
  const { salt, hash } = hashPassword(password);
  const user = {
    id: db.id('user'),
    email,
    name,
    salt,
    hash,
    createdAt: now(),
    settings: { theme: 'dark', rightPanelOpen: true, sidebarCollapsed: false, skills: [] },
  };
  db.insert('users', user);
  const project = {
    id: db.id('project'),
    userId: user.id,
    name: 'My First Roblox Game',
    description: 'Default RoForge project — rename it or create your own.',
    coverAssetId: null,
    memory: '',
    settings: {},
    createdAt: now(),
    updatedAt: now(),
  };
  db.insert('projects', project);
  const session = createSession(user.id);
  res.setHeader('Set-Cookie', sessionCookie(session.token, session.expiresAt));
  res.json({ user: publicUser(user), defaultProjectId: project.id });
});

router.post('/auth/login', (req, res) => {
  const email = str(req.body?.email, 200).trim().toLowerCase();
  const password = String(req.body?.password || '');
  const user = db.find('users', (u) => u.email === email);
  if (!user || !verifyPassword(password, user.salt, user.hash)) {
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }
  const session = createSession(user.id);
  res.setHeader('Set-Cookie', sessionCookie(session.token, session.expiresAt));
  res.json({ user: publicUser(user) });
});

router.post('/auth/logout', (req, res) => {
  const cookie = req.headers.cookie || '';
  const token = /roforge_session=([^;]+)/.exec(cookie)?.[1];
  if (token) db.remove('sessions', (s) => s.token === token);
  res.setHeader('Set-Cookie', clearCookie());
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  const user = requireAuthSoft(req);
  if (!user) return res.json({ user: null, providers: providers.providerStatus() });
  res.json({ user: publicUser(user), providers: providers.providerStatus(), studio: studio.statusFor(user.id) });
});

function requireAuthSoft(req) {
  try {
    const cookie = req.headers.cookie || '';
    const token = /roforge_session=([^;]+)/.exec(cookie)?.[1];
    if (!token) return null;
    const session = db.find('sessions', (s) => s.token === token);
    if (!session || session.expiresAt < now()) return null;
    return db.find('users', (u) => u.id === session.userId) || null;
  } catch {
    return null;
  }
}

router.patch('/me', requireAuth, (req, res) => {
  const user = req.user;
  if (req.body?.name) user.name = str(req.body.name, 80).trim() || user.name;
  if (req.body?.settings && typeof req.body.settings === 'object') {
    user.settings = { ...(user.settings || {}), ...req.body.settings };
  }
  if (req.body?.password) {
    if (String(req.body.password).length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }
    const { salt, hash } = hashPassword(String(req.body.password));
    user.salt = salt;
    user.hash = hash;
  }
  db.save();
  res.json({ user: publicUser(user) });
});

/* ------------------------------------------------------------------ */
/* Projects                                                            */
/* ------------------------------------------------------------------ */

router.get('/projects', requireAuth, (req, res) => {
  const user = req.user;
  const projects = db
    .filter('projects', (p) => p.userId === user.id)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((p) => {
      const assets = db.filter('assets', (a) => a.userId === user.id && a.projectId === p.id);
      const cover = p.coverAssetId ? db.find('assets', (a) => a.id === p.coverAssetId) : assets.find((a) => a.kind === 'image');
      return {
        ...p,
        assetCount: assets.length,
        conversationCount: db.filter('conversations', (c) => c.userId === user.id && c.projectId === p.id).length,
        coverUrl: cover?.filename ? `/api/assets/${cover.id}/file` : null,
      };
    });
  res.json({ projects });
});

router.post('/projects', requireAuth, (req, res) => {
  const user = req.user;
  const project = {
    id: db.id('project'),
    userId: user.id,
    name: str(req.body?.name, 100).trim() || 'Untitled project',
    description: str(req.body?.description, 500),
    coverAssetId: null,
    memory: '',
    settings: {},
    createdAt: now(),
    updatedAt: now(),
  };
  db.insert('projects', project);
  res.json({ project });
});

router.patch('/projects/:id', requireAuth, (req, res) => {
  const project = ownedProject(req.user, req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  if (req.body?.name !== undefined) project.name = str(req.body.name, 100).trim() || project.name;
  if (req.body?.description !== undefined) project.description = str(req.body.description, 500);
  if (req.body?.memory !== undefined) project.memory = str(req.body.memory, 8000);
  if (req.body?.coverAssetId !== undefined) project.coverAssetId = req.body.coverAssetId || null;
  project.updatedAt = now();
  db.save();
  res.json({ project });
});

router.delete('/projects/:id', requireAuth, (req, res) => {
  const project = ownedProject(req.user, req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  db.remove('assets', (a) => a.projectId === project.id);
  db.remove('conversations', (c) => c.projectId === project.id);
  db.remove('projects', (p) => p.id === project.id);
  res.json({ ok: true });
});

router.get('/stats', requireAuth, (req, res) => {
  const user = req.user;
  const assets = db.filter('assets', (a) => a.userId === user.id);
  const byCategory = {};
  assets.forEach((a) => {
    byCategory[a.category] = (byCategory[a.category] || 0) + 1;
  });
  res.json({
    projects: db.filter('projects', (p) => p.userId === user.id).length,
    conversations: db.filter('conversations', (c) => c.userId === user.id).length,
    assets: assets.length,
    byCategory,
    recent: assets
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 8)
      .map(assetLite),
    providers: providers.providerStatus(),
    studio: studio.statusFor(user.id),
  });
});

/* ------------------------------------------------------------------ */
/* Conversations                                                       */
/* ------------------------------------------------------------------ */

router.get('/conversations', requireAuth, (req, res) => {
  const user = req.user;
  const projectId = req.query.projectId ? String(req.query.projectId) : null;
  const list = db
    .filter('conversations', (c) => c.userId === user.id && (!projectId || c.projectId === projectId))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((c) => ({
      id: c.id,
      title: c.title,
      projectId: c.projectId,
      tool: c.tool,
      messageCount: c.messages.length,
      updatedAt: c.updatedAt,
      createdAt: c.createdAt,
    }));
  res.json({ conversations: list });
});

router.post('/conversations', requireAuth, (req, res) => {
  const user = req.user;
  const conv = {
    id: db.id('conv'),
    userId: user.id,
    projectId: req.body?.projectId || null,
    title: str(req.body?.title, 100) || 'New conversation',
    tool: str(req.body?.tool, 40) || 'chat',
    messages: [],
    createdAt: now(),
    updatedAt: now(),
  };
  db.insert('conversations', conv);
  res.json({ conversation: { ...conv, messages: [] } });
});

router.get('/conversations/:id', requireAuth, (req, res) => {
  const conv = db.find('conversations', (c) => c.id === req.params.id && c.userId === req.user.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  const assetsById = new Map(
    db.filter('assets', (a) => a.userId === req.user.id).map((a) => [a.id, a]),
  );
  const messages = conv.messages.map((m) => ({
    ...m,
    attachments: (m.attachments || []).map((att) => {
      const asset = assetsById.get(att.assetId);
      return asset ? { ...att, asset: assetLite(asset) } : att;
    }),
  }));
  res.json({ conversation: { ...conv, messages } });
});

router.patch('/conversations/:id', requireAuth, (req, res) => {
  const conv = db.find('conversations', (c) => c.id === req.params.id && c.userId === req.user.id);
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  if (req.body?.title !== undefined) conv.title = str(req.body.title, 100).trim() || conv.title;
  if (req.body?.projectId !== undefined) conv.projectId = req.body.projectId || null;
  conv.updatedAt = now();
  db.save();
  res.json({ conversation: { id: conv.id, title: conv.title, projectId: conv.projectId } });
});

router.delete('/conversations/:id', requireAuth, (req, res) => {
  const removed = db.remove(
    'conversations',
    (c) => c.id === req.params.id && c.userId === req.user.id,
  );
  res.json({ ok: Boolean(removed) });
});

/* ------------------------------------------------------------------ */
/* Chat (SSE)                                                          */
/* ------------------------------------------------------------------ */

router.post('/chat', requireAuth, async (req, res) => {
  const user = req.user;
  const body = req.body || {};
  const tool = str(body.tool, 40) || 'chat';
  const project = ownedProject(user, body.projectId);
  const skillIds = Array.isArray(body.skillIds) ? body.skillIds.slice(0, 12).map((s) => str(s, 60)) : [];

  let conv = body.conversationId
    ? db.find('conversations', (c) => c.id === body.conversationId && c.userId === user.id)
    : null;
  if (!conv) {
    conv = {
      id: db.id('conv'),
      userId: user.id,
      projectId: project?.id || null,
      title: 'New conversation',
      tool,
      messages: [],
      createdAt: now(),
      updatedAt: now(),
    };
    db.insert('conversations', conv);
  }
  if (project && conv.projectId !== project.id) conv.projectId = project.id;

  const userAssets = db.filter('assets', (a) => a.userId === user.id);
  const assetsById = new Map(userAssets.map((a) => [a.id, a]));

  const attachments = (Array.isArray(body.attachments) ? body.attachments : [])
    .slice(0, 12)
    .map((att) => {
      const asset = assetsById.get(att.assetId || att.id);
      if (!asset) return null;
      return {
        assetId: asset.id,
        name: asset.name,
        mime: asset.mime,
        kind: att.kind || asset.kind,
        note: str(att.note, 300),
      };
    })
    .filter(Boolean);

  const regenerate = Boolean(body.regenerate);
  if (regenerate) {
    while (conv.messages.length && conv.messages[conv.messages.length - 1].role === 'assistant') {
      conv.messages.pop();
    }
  } else {
    const text = str(body.message, 20000);
    if (!text.trim() && !attachments.length) {
      return res.status(400).json({ error: 'Write a message or attach a file first.' });
    }
    conv.messages.push({
      id: db.id('msg'),
      role: 'user',
      content: text,
      attachments,
      createdAt: now(),
      skillIds,
    });
    if (conv.messages.filter((m) => m.role === 'user').length === 1) {
      conv.title = conversationTitle(text || attachments[0]?.name || 'New conversation');
    }
  }
  const lastUser = [...conv.messages].reverse().find((m) => m.role === 'user');
  if (!lastUser) return res.status(400).json({ error: 'Nothing to answer — send a message first.' });

  conv.updatedAt = now();
  db.save();

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();

  const send = (event, data) => {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      /* client gone */
    }
  };

  send('meta', { conversationId: conv.id, title: conv.title });

  const customSkills = db.filter('skills', (s) => s.userId === user.id);
  const skills = selectSkills({
    message: lastUser.content || '',
    tool,
    explicit: skillIds,
    custom: customSkills,
  });
  const studioStatus = studio.statusFor(user.id);
  const projectAssets = userAssets
    .filter((a) => !project || a.projectId === project.id)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 40);

  const system = buildSystemPrompt({
    user,
    project,
    skills,
    assets: projectAssets,
    studio: studioStatus,
    tool,
    projectMemory: project?.memory || '',
  });

  const providerMessages = [
    { role: 'system', content: system },
    ...buildProviderMessages({ conversation: conv, assetsById }),
  ];

  let aborted = false;
  req.on('close', () => {
    aborted = true;
  });

  const finish = (payload) => {
    const message = {
      id: db.id('msg'),
      role: 'assistant',
      createdAt: now(),
      skillIds: skills.map((s) => s.id),
      ...payload,
    };
    conv.messages.push(message);
    conv.updatedAt = now();
    db.save();
    send('done', { message, title: conv.title });
    res.end();
  };

  const fail = (err) => {
    const message = err?.message || 'The AI request failed.';
    send('error', { message, code: err?.code || 'chat_error', detail: err?.detail || '' });
    finish({ content: '', error: true, errorMessage: message });
  };

  const tools = studio.toolDefinitions(user.id);
  const chatProvider = providers.resolveChatProvider();
  const useStudioTools = tools.length > 0 && chatProvider?.supportsTools;

  if (useStudioTools) {
    // Tool loop: inspect → act → report, then answer.
    const messages = [...providerMessages];
    const toolLog = [];
    let finalText = '';
    let iteration = 0;
    let pendingApproval = null;
    try {
      while (iteration < 6) {
        iteration += 1;
        if (aborted) break;
        send('status', { text: iteration === 1 ? 'Thinking, with Roblox Studio tools available…' : 'Continuing with Studio…' });
        const result = await providers.chatComplete({ messages, tools, temperature: 0.6, maxTokens: 6000 });
        if (result.toolCalls?.length) {
          messages.push({ role: 'assistant', content: result.text || '', toolCalls: result.toolCalls });
          for (const call of result.toolCalls) {
            send('status', { text: `Studio → ${call.name}` });
            const outcome = await studio.callTool({
              userId: user.id,
              name: call.name,
              args: call.args || {},
              autoApprove: false,
              conversationId: conv.id,
            });
            toolLog.push({ name: call.name, args: call.args || {}, outcome });
            send('tool', { name: call.name, args: call.args || {}, outcome });
            if (outcome.status === 'pending_approval') {
              pendingApproval = outcome;
              messages.push({
                role: 'tool',
                toolCallId: call.id,
                content: `RoForge paused ${call.name}: destructive Studio operations need the user's approval. Ask the user to approve it in the Roblox Studio panel.`,
              });
            } else {
              const content =
                outcome.status === 'offline' || outcome.status === 'timeout'
                  ? String(outcome.error || outcome.status)
                  : JSON.stringify(outcome.result ?? null).slice(0, 8000);
              messages.push({ role: 'tool', toolCallId: call.id, content });
            }
          }
          if (pendingApproval) break;
          continue;
        }
        finalText = result.text || '';
        break;
      }
      if (pendingApproval) {
        finalText =
          (finalText ? `${finalText}\n\n` : '') +
          `I've queued \`${pendingApproval.callId ? 'that Studio operation' : 'the operation'}\` but it needs your approval before it runs. Open **Roblox Studio → Pending approvals** and approve it, then ask me to continue.`;
      }
      if (!finalText) {
        finalText =
          'I finished the Studio work but did not get a written summary back. Check the operation log in the Roblox Studio panel for what ran.';
      }
      send('delta', { text: finalText });
      finish({ content: finalText, model: result_model(chatProvider), provider: chatProvider?.label, toolCalls: toolLog });
    } catch (err) {
      fail(err);
    }
    return;
  }

  try {
    const stream = await providers.chatStream({
      messages: providerMessages,
      temperature: 0.7,
      maxTokens: 8192,
      onDelta: (delta) => {
        if (!aborted) send('delta', { text: delta });
      },
    });
    finish({ content: stream.text, model: stream.model, provider: stream.provider });
  } catch (err) {
    fail(err);
  }
});

function result_model(provider) {
  return provider?.model || null;
}

/* ------------------------------------------------------------------ */
/* Uploads                                                             */
/* ------------------------------------------------------------------ */

router.post('/uploads', requireAuth, (req, res) => {
  const body = req.body || {};
  const parsed = dataUrlToBuffer(body.dataUrl);
  if (!parsed) return res.status(400).json({ error: 'The upload was not a valid data URL.' });
  if (parsed.buffer.length > 40 * 1024 * 1024) {
    return res.status(413).json({ error: 'Files are limited to 40 MB.' });
  }
  const mime = str(body.mime, 120) || parsed.mime;
  const kind = str(body.kind, 20) || (mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : 'file');
  const asset = createAsset(req.user, {
    projectId: ownedProject(req.user, body.projectId)?.id || null,
    name: str(body.name, 140) || `upload-${Date.now()}`,
    category: str(body.category, 40) || (kind === 'image' ? 'image' : 'upload'),
    kind,
    mime,
    buffer: parsed.buffer,
    width: Number(body.width) || null,
    height: Number(body.height) || null,
    meta: {
      upload: true,
      originalName: str(body.name, 140),
      frames: Number(body.frames) || 0,
      duration: Number(body.duration) || 0,
    },
  });
  res.json({ asset: assetLite(asset) });
});

/* ------------------------------------------------------------------ */
/* Assets                                                              */
/* ------------------------------------------------------------------ */

router.get('/assets', requireAuth, (req, res) => {
  const user = req.user;
  const { projectId, category, q, favorite } = req.query;
  let list = db.filter('assets', (a) => a.userId === user.id);
  if (projectId) list = list.filter((a) => a.projectId === String(projectId));
  if (category && category !== 'all') list = list.filter((a) => a.category === String(category));
  if (favorite === 'true') list = list.filter((a) => a.favorite);
  if (q) {
    const needle = String(q).toLowerCase();
    list = list.filter(
      (a) =>
        a.name.toLowerCase().includes(needle) ||
        a.category.toLowerCase().includes(needle) ||
        String(a.meta?.prompt || '').toLowerCase().includes(needle),
    );
  }
  list.sort((a, b) => b.createdAt - a.createdAt);
  res.json({ assets: list.map(assetLite) });
});

router.get('/assets/:id', requireAuth, (req, res) => {
  const asset = ownedAsset(req.user, req.params.id);
  if (!asset) return res.status(404).json({ error: 'Asset not found.' });
  res.json({ asset: assetFull(asset) });
});

router.patch('/assets/:id', requireAuth, (req, res) => {
  const asset = ownedAsset(req.user, req.params.id);
  if (!asset) return res.status(404).json({ error: 'Asset not found.' });
  if (req.body?.name !== undefined) asset.name = str(req.body.name, 140).trim() || asset.name;
  if (req.body?.folder !== undefined) asset.folder = str(req.body.folder, 60);
  if (req.body?.favorite !== undefined) asset.favorite = Boolean(req.body.favorite);
  if (req.body?.projectId !== undefined) asset.projectId = ownedProject(req.user, req.body.projectId)?.id || null;
  if (req.body?.data !== undefined) asset.data = req.body.data;
  asset.updatedAt = now();
  db.save();
  res.json({ asset: assetFull(asset) });
});

router.delete('/assets/:id', requireAuth, (req, res) => {
  const asset = ownedAsset(req.user, req.params.id);
  if (!asset) return res.status(404).json({ error: 'Asset not found.' });
  if (asset.filename) deleteAssetFile(asset.filename);
  db.remove('assets', (a) => a.id === asset.id);
  res.json({ ok: true });
});

router.get('/assets/:id/file', requireAuth, (req, res) => {
  const asset = ownedAsset(req.user, req.params.id);
  if (!asset) return res.status(404).json({ error: 'Asset not found.' });
  const file = readAssetFile(asset.filename);
  if (!file) return res.status(404).json({ error: 'This asset has no stored file.' });
  res.type(asset.mime || 'application/octet-stream');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(file);
});

router.get('/assets/:id/download', requireAuth, (req, res) => {
  const asset = ownedAsset(req.user, req.params.id);
  if (!asset) return res.status(404).json({ error: 'Asset not found.' });
  const format = str(req.query.format, 12) || defaultFormat(asset);
  try {
    const out = buildExport(asset, format);
    res.setHeader('Content-Type', out.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
    res.send(out.body);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

function defaultFormat(asset) {
  if (asset.category === 'model' || asset.category === 'weapon' || asset.category === 'character' || asset.category === 'pet' || asset.category === 'map') return 'obj';
  if (asset.category === 'ui') return 'lua';
  if (asset.category === 'animation') return 'lua';
  if (asset.category === 'script') return 'lua';
  return 'original';
}

function buildExport(asset, format) {
  const base = slug(asset.name);
  if (format === 'original' || !asset.data) {
    const file = readAssetFile(asset.filename);
    if (!file) throw new Error('This asset has no downloadable file. Use one of its export formats instead.');
    return {
      filename: `${base}${path.extname(file) || extForMime(asset.mime, '.bin')}`,
      mime: asset.mime || 'application/octet-stream',
      body: fs.readFileSync(file),
    };
  }
  if (asset.category === 'model' || asset.data?.parts) {
    const model = asset.data;
    if (format === 'obj') {
      const { obj } = toObj(model, { mtlName: `${base}.mtl` });
      return { filename: `${base}.obj`, mime: 'text/plain; charset=utf-8', body: obj };
    }
    if (format === 'mtl') {
      const { mtl } = toObj(model, { mtlName: `${base}.mtl` });
      return { filename: `${base}.mtl`, mime: 'text/plain; charset=utf-8', body: mtl };
    }
    if (format === 'glb') return { filename: `${base}.glb`, mime: 'model/gltf-binary', body: toGlb(model) };
    if (format === 'rbxmx') return { filename: `${base}.rbxmx`, mime: 'application/xml', body: toRbxmx(model) };
    if (format === 'lua') return { filename: `${base}.lua`, mime: 'text/plain; charset=utf-8', body: modelToLuau(model) };
    if (format === 'json') return { filename: `${base}.json`, mime: 'application/json', body: JSON.stringify(model, null, 2) };
  }
  if (asset.category === 'ui' && asset.data?.ui) {
    if (format === 'lua') return { filename: `${base}.lua`, mime: 'text/plain; charset=utf-8', body: uiToLuau(asset.data.ui) };
    if (format === 'rbxmx') return { filename: `${base}.rbxmx`, mime: 'application/xml', body: uiToRbxmx(asset.data.ui) };
    if (format === 'json') return { filename: `${base}.json`, mime: 'application/json', body: JSON.stringify(asset.data, null, 2) };
  }
  if (asset.category === 'animation' && asset.data?.tracks) {
    if (format === 'lua') return { filename: `${base}.lua`, mime: 'text/plain; charset=utf-8', body: animationToLuau(asset.data) };
    if (format === 'rbxmx') return { filename: `${base}.rbxmx`, mime: 'application/xml', body: animationToKeyframeSequence(asset.data) };
    if (format === 'json') return { filename: `${base}.json`, mime: 'application/json', body: animationToJson(asset.data) };
  }
  const file = readAssetFile(asset.filename);
  if (!file) throw new Error(`Format "${format}" is not available for this asset.`);
  return { filename: `${base}${path.extname(file)}`, mime: asset.mime || 'application/octet-stream', body: fs.readFileSync(file) };
}

/* ------------------------------------------------------------------ */
/* Image generation                                                    */
/* ------------------------------------------------------------------ */

const IMAGE_PRESETS = {
  thumbnail: {
    label: 'Roblox game thumbnail',
    width: 1920,
    height: 1080,
    composition:
      'Compose as a Roblox game thumbnail: strong focal subject on the right or centre, dramatic rim lighting, readable silhouette, deep navy-to-blue background with glow, high contrast, clean negative space in the lower left for a title. No UI chrome, no watermark.',
  },
  icon: {
    label: 'Roblox game icon',
    width: 512,
    height: 512,
    composition:
      'Compose as a square Roblox game icon: one bold centred subject filling ~70% of the frame, minimal background, extremely readable at 128 px, no small details, no text.',
  },
  gamepass: {
    label: 'Roblox gamepass icon',
    width: 150,
    height: 150,
    composition:
      'Compose as a tiny 150×150 Roblox gamepass icon: a single clear object or character head, thick shapes, 3–4 flat colours, maximum contrast so it stays readable at 64 px, no text, no thin lines.',
  },
  texture: {
    label: 'Seamless texture',
    width: 1024,
    height: 1024,
    composition:
      'Produce a seamless tileable texture, flat lighting, no shadows from a light direction, no objects, no text, edge-to-edge pattern that tiles perfectly.',
  },
  custom: {
    label: 'Custom canvas',
    width: 1024,
    height: 1024,
    composition: 'Compose for the requested aspect ratio with a clean, professional Roblox-ready look.',
  },
};

router.post('/generate/image', requireAuth, async (req, res) => {
  const user = req.user;
  const body = req.body || {};
  const presetKey = IMAGE_PRESETS[body.preset] ? body.preset : 'custom';
  const preset = IMAGE_PRESETS[presetKey];
  const width = Math.min(Math.max(Number(body.width) || preset.width, 64), 4096);
  const height = Math.min(Math.max(Number(body.height) || preset.height, 64), 4096);
  const count = Math.min(Math.max(Number(body.count) || 1, 1), 4);
  const prompt = str(body.prompt, 4000).trim();
  if (!prompt) return res.status(400).json({ error: 'Describe what you want to generate first.' });
  if (!providers.resolveImageProvider()) {
    return res.status(400).json({
      error:
        'AI image generation needs an image provider. Add OPENAI_API_KEY in Settings → Environment variables, or use the Local compositor engine to build a composition without a model.',
      code: 'no_image_provider',
    });
  }
  const project = ownedProject(user, body.projectId);
  const references = (Array.isArray(body.referenceAssetIds) ? body.referenceAssetIds : [])
    .map((id) => ownedAsset(user, id))
    .filter((a) => a && a.filename && a.kind === 'image')
    .slice(0, 4)
    .map((a) => {
      const file = readAssetFile(a.filename);
      if (!file) return null;
      const buf = fs.readFileSync(file);
      return { dataUrl: `data:${a.mime};base64,${buf.toString('base64')}`, name: a.name };
    })
    .filter(Boolean);

  const styleLine = body.style ? `Art direction: ${str(body.style, 300)}.` : '';
  const textLine = body.text
    ? `Include the title text "${str(body.text, 60)}" in a bold, readable Roblox-style display font, integrated into the composition.`
    : 'Do not include any text or logos.';
  const finalPrompt = [
    `Roblox ${preset.label} artwork. ${prompt}.`,
    preset.composition,
    styleLine,
    textLine,
    `Target canvas ${width}×${height} (${presetKey === 'thumbnail' ? '16:9' : 'square'}).`,
    references.length ? 'Use the attached reference images for the subject, colours and style.' : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const results = await providers.generateImages({
      prompt: finalPrompt,
      count,
      size: providers.providerImageSize(width, height),
      referenceImages: references,
    });
    if (!results.length) {
      return res.status(502).json({ error: 'The image provider returned no images. Try again or reword the prompt.' });
    }
    const assets = [];
    for (const [i, item] of results.entries()) {
      let buffer = null;
      let mime = 'image/png';
      if (item.b64) buffer = Buffer.from(item.b64, 'base64');
      else if (item.url) {
        const dataUrl = await providers.fetchImageAsBase64(item.url);
        const parsed = dataUrlToBuffer(dataUrl);
        if (parsed) {
          buffer = parsed.buffer;
          mime = parsed.mime;
        }
      }
      if (!buffer) continue;
      const size = pngSize(buffer);
      assets.push(
        createAsset(user, {
          projectId: project?.id || null,
          name: `${str(body.name, 80) || preset.label} ${i + 1}`,
          category: presetKey === 'thumbnail' ? 'thumbnail' : presetKey === 'icon' ? 'icon' : presetKey === 'gamepass' ? 'gamepass' : presetKey === 'texture' ? 'texture' : 'image',
          kind: 'image',
          mime,
          buffer,
          width: size?.width || width,
          height: size?.height || height,
          meta: {
            prompt: finalPrompt,
            userPrompt: prompt,
            preset: presetKey,
            style: str(body.style, 300),
            engine: 'ai',
            provider: 'image',
            model: item.model,
            revisedPrompt: item.revisedPrompt || null,
            references: references.map((r) => r.name),
            requestedSize: `${width}×${height}`,
          },
        }),
      );
    }
    if (!assets.length) return res.status(502).json({ error: 'The provider returned unusable image data.' });
    res.json({ assets: assets.map(assetLite) });
  } catch (err) {
    res.status(err.status || 502).json({ error: err.message, code: err.code || 'image_error', detail: err.detail || '' });
  }
});

/* ------------------------------------------------------------------ */
/* 3D model generation                                                 */
/* ------------------------------------------------------------------ */

const MODEL_CATEGORIES = ['weapon', 'character', 'pet', 'environment', 'vehicle', 'prop', 'other'];

router.post('/generate/model', requireAuth, async (req, res) => {
  const user = req.user;
  const body = req.body || {};
  const prompt = str(body.prompt, 2000).trim();
  const engine = body.engine === 'ai' ? 'ai' : 'template';
  const project = ownedProject(user, body.projectId);
  let model = null;

  try {
    if (body.templateId) {
      model = buildModelTemplate(str(body.templateId, 60));
      if (!model) return res.status(404).json({ error: 'That template does not exist.' });
      if (prompt) {
        model = buildModel(detectBuilder(prompt) || model.builder, prompt, str(body.name, 60) || model.name);
      }
    } else if (engine === 'ai') {
      const reply = await providers.chatComplete({
        messages: [
          {
            role: 'system',
            content:
              'You are a Roblox 3D modelling engine. Reply with JSON only, no prose. Schema: {"name":string,"parts":[{"name":string,"shape":"Block"|"Cylinder"|"Sphere"|"Wedge","position":[x,y,z],"size":[x,y,z],"rotation":[rx,ry,rz],"color":"#rrggbb","material":"Plastic"|"SmoothPlastic"|"Neon"|"Metal"|"Wood"|"WoodPlanks"|"Concrete"|"Brick"|"Cobblestone"|"Granite"|"Marble"|"Slate"|"Sand"|"Fabric"|"Glass"|"Ice"|"ForceField"|"DiamondPlate"|"CorrodedMetal"|"Foil"|"Grass"|"LeafyGrass"|"Rock"|"Sandstone"|"Basalt"|"CrackedLava"|"Limestone"|"Mud"|"Pavement"|"Plaster"|"Salt"|"Snow"|"Asphalt"|"Glacier","group":string}]}. Rules: units are Roblox studs, the model stands on y=0 and is centred on x/z, 8–60 parts, build with primitives only, keep proportions believable, use materials and colours that match the request. Return JSON only.',
          },
          {
            role: 'user',
            content: `Model request: ${prompt || 'a futuristic rifle'}\nCategory: ${str(body.category, 30) || 'weapon'}`,
          },
        ],
        temperature: 0.5,
        maxTokens: 4000,
      });
      model = validateModel(extractJson(reply.text));
    } else {
      const kind = detectBuilder(prompt) || str(body.category, 30) || 'rifle';
      model = buildModel(kind, prompt, str(body.name, 60) || undefined);
    }

    const asset = createAsset(user, {
      projectId: project?.id || null,
      name: str(body.name, 80) || model.name,
      category:
        str(body.category, 30) === 'weapon'
          ? 'model'
          : ['character', 'pet', 'map', 'model'].includes(str(body.category, 30))
            ? str(body.category, 30)
            : 'model',
      kind: 'model',
      mime: 'application/json',
      data: model,
      meta: {
        prompt,
        engine: model.builder === 'ai' ? 'ai' : 'template',
        templateId: body.templateId || null,
        partCount: model.parts.length,
        groups: model.groups,
        formats: ['obj', 'mtl', 'glb', 'rbxmx', 'lua', 'json'],
      },
    });
    res.json({ asset: assetFull(asset) });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message, code: err.code || 'model_error', detail: err.detail || '' });
  }
});

router.post('/generate/model/edit', requireAuth, async (req, res) => {
  const user = req.user;
  const body = req.body || {};
  const asset = ownedAsset(user, body.assetId);
  if (!asset || !asset.data?.parts) return res.status(404).json({ error: 'Model asset not found.' });
  const instruction = str(body.instruction, 2000).trim();
  if (!instruction) return res.status(400).json({ error: 'Describe the change you want.' });
  try {
    const reply = await providers.chatComplete({
      messages: [
        {
          role: 'system',
          content:
            'You edit an existing Roblox part-list model. Return JSON only with the same schema {"name":string,"parts":[{"name","shape","position","size","rotation","color","material","group"}]}. Change ONLY what the instruction asks for; keep every other part identical (same names, positions, sizes, colours). Do not add or remove unrelated parts.',
        },
        {
          role: 'user',
          content: `Current model JSON:\n${JSON.stringify({ name: asset.data.name, parts: asset.data.parts })}\n\nRequested change: ${instruction}`,
        },
      ],
      temperature: 0.3,
      maxTokens: 6000,
    });
    const model = validateModel(extractJson(reply.text));
    asset.data = model;
    asset.meta = { ...asset.meta, lastEdit: instruction, editedAt: now() };
    asset.updatedAt = now();
    db.save();
    res.json({ asset: assetFull(asset) });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message, code: err.code || 'model_edit_error' });
  }
});

/* ------------------------------------------------------------------ */
/* UI generation                                                       */
/* ------------------------------------------------------------------ */

router.post('/generate/ui', requireAuth, async (req, res) => {
  const user = req.user;
  const body = req.body || {};
  const prompt = str(body.prompt, 3000).trim();
  const engine = body.engine === 'ai' ? 'ai' : 'template';
  const project = ownedProject(user, body.projectId);
  try {
    let ui;
    if (body.templateId) {
      ui = buildUiTemplate(str(body.templateId, 60));
      if (!ui) return res.status(404).json({ error: 'That UI template does not exist.' });
      if (prompt) {
        ui = await aiUi(prompt, project);
      }
    } else if (engine === 'ai') {
      ui = await aiUi(prompt, project);
    } else {
      if (!prompt) return res.status(400).json({ error: 'Describe the interface you want.' });
      ui = await aiUi(prompt, project);
    }
    const asset = createAsset(user, {
      projectId: project?.id || null,
      name: str(body.name, 80) || `${ui.name || 'UI'} design`,
      category: 'ui',
      kind: 'ui',
      mime: 'application/json',
      data: { ui },
      meta: {
        prompt,
        engine: body.templateId ? 'template' : 'ai',
        templateId: body.templateId || null,
        nodeCount: countNodes(ui),
        classes: [...new Set(collectClasses(ui))],
        formats: ['lua', 'rbxmx', 'json'],
      },
    });
    res.json({ asset: assetFull(asset) });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message, code: err.code || 'ui_error', detail: err.detail || '' });
  }
});

function collectClasses(n, out = []) {
  out.push(n.class);
  (n.children || []).forEach((c) => collectClasses(c, out));
  return out;
}

async function aiUi(prompt, project) {
  if (!prompt) throw new Error('Describe the interface you want.');
  const reply = await providers.chatComplete({
    messages: [
      {
        role: 'system',
        content: `You generate Roblox GUI trees. Reply with JSON only.
Schema: {"name":string,"class":"ScreenGui"|"Frame"|"ScrollingFrame"|"TextLabel"|"TextButton"|"ImageLabel"|"ImageButton"|"TextBox"|"UICorner"|"UIStroke"|"UIPadding"|"UIGridLayout"|"UIListLayout"|"UIGradient","props":{"Position":[x,y],"Size":[x,y],"AnchorPoint":[x,y],"BackgroundColor3":"#rrggbb","BackgroundTransparency":0-1,"Text":string,"TextColor3":"#rrggbb","TextSize":number,"Font":"Gotham"|"GothamBold"|"GothamBlack"|"SourceSans"|"SourceSansBold"|"Code"|"Arial"|"ArialBold","TextXAlignment":"Left"|"Center"|"Right","TextYAlignment":"Top"|"Center"|"Bottom","ClipsDescendants":bool,"Visible":bool,"Image":string,"Corner":number,"Stroke":{"Thickness":number,"Color":"#rrggbb","Transparency":0-1},"Gradient":{"Color":["#rrggbb","#rrggbb"],"Rotation":number},"Layout":{"Type":"UIListLayout"|"UIGridLayout","Padding":number,"CellSize":[x,y],"FillDirection":"Vertical"|"Horizontal"},"Scrollable":bool,"CanvasSize":[x,y],"Padding":number},"children":[...]}
Rules: the root must be a ScreenGui. Position/Size use Roblox UDim2 pairs ([scale, offset]). Prefer scale for responsive layout. Use a dark navy/blue professional theme unless asked otherwise. Use Gotham fonts. Every TextButton must have a clear Text. Maximum depth 6, maximum 60 nodes. Return JSON only, no prose.`,
      },
      {
        role: 'user',
        content: `Build this Roblox UI: ${prompt}${project ? `\nGame context: ${project.name} — ${project.description || ''}` : ''}`,
      },
    ],
    temperature: 0.5,
    maxTokens: 6000,
  });
  const parsed = extractJson(reply.text);
  const ui = parsed?.class === 'ScreenGui' ? wrapInScreenGui(parsed) : wrapInScreenGui(parsed?.ui || parsed);
  if (!ui || !countNodes(ui)) throw new Error('The AI returned an empty UI layout.');
  return ui;
}

/* ------------------------------------------------------------------ */
/* Animation generation                                                */
/* ------------------------------------------------------------------ */

router.post('/generate/animation', requireAuth, async (req, res) => {
  const user = req.user;
  const body = req.body || {};
  const rig = body.rig === 'R6' ? 'R6' : 'R15';
  const project = ownedProject(user, body.projectId);
  const prompt = str(body.prompt, 2000).trim();
  try {
    let anim;
    if (body.presetId) {
      anim = buildAnimationTemplate(str(body.presetId, 40), rig);
      if (!anim) return res.status(404).json({ error: 'That animation preset does not exist.' });
    } else if (body.engine === 'ai') {
      const joints = rig === 'R6'
        ? 'RootJoint, Neck, Left Shoulder, Right Shoulder, Left Hip, Right Hip'
        : 'Root, Waist, Neck, LeftShoulder, RightShoulder, LeftElbow, RightElbow, LeftWrist, RightWrist, LeftHip, RightHip, LeftKnee, RightKnee, LeftAnkle, RightAnkle';
      const reply = await providers.chatComplete({
        messages: [
          {
            role: 'system',
            content: `You generate Roblox ${rig} keyframe animations. Reply with JSON only.
Schema: {"rig":"${rig}","name":string,"priority":"Idle"|"Movement"|"Action"|"Action2"|"Action3"|"Action4"|"Core","duration":seconds,"looped":bool,"tracks":[{"joint":one of [${joints}],"keys":[{"t":seconds,"rx":degrees,"ry":degrees,"rz":degrees}]}]}
Rules: 0.3–6 seconds, 2–6 keys per track, 1–14 tracks, angles in degrees (safe range -120..120), first and last key match for loops, name joints exactly as listed. Return JSON only.`,
          },
          { role: 'user', content: `Animation request: ${prompt || 'idle breathing loop'}` },
        ],
        temperature: 0.4,
        maxTokens: 4000,
      });
      anim = normalizeAnimation(extractJson(reply.text));
    } else {
      anim = presetAnimation(detectAnimationPreset(prompt) || 'idle', rig);
    }
    if (prompt && body.presetId) anim.name = str(prompt, 40) || anim.name;
    const asset = createAsset(user, {
      projectId: project?.id || null,
      name: str(body.name, 80) || anim.name,
      category: 'animation',
      kind: 'animation',
      mime: 'application/json',
      data: anim,
      meta: {
        prompt,
        rig,
        presetId: body.presetId || null,
        engine: body.engine === 'ai' ? 'ai' : 'preset',
        duration: anim.duration,
        tracks: anim.tracks.length,
        formats: ['lua', 'rbxmx', 'json'],
        note: 'Local keyframes only — no Roblox animation ID exists until you upload the KeyframeSequence through Studio.',
      },
    });
    res.json({ asset: assetFull(asset) });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message, code: err.code || 'animation_error', detail: err.detail || '' });
  }
});

function detectAnimationPreset(prompt = '') {
  const text = String(prompt).toLowerCase();
  const map = [
    ['run', /run|sprint|jog/],
    ['walk', /walk|stroll/],
    ['idle', /idle|breath|stand/],
    ['jump', /jump|leap|vault/],
    ['attack', /attack|punch|slash|swing|shoot|fire/],
    ['reload', /reload|re-chamber|magazine/],
    ['dance', /dance|emote|celebrate/],
    ['sit', /sit|seat/],
    ['death', /death|die|collapse|ragdoll/],
  ];
  return map.find(([, re]) => re.test(text))?.[0] || null;
}

/* ------------------------------------------------------------------ */
/* Script generation / debugging                                       */
/* ------------------------------------------------------------------ */

router.post('/generate/script', requireAuth, async (req, res) => {
  const user = req.user;
  const body = req.body || {};
  const prompt = str(body.prompt, 20000).trim();
  if (!prompt) return res.status(400).json({ error: 'Describe the script or paste the code you want help with.' });
  const mode = ['generate', 'fix', 'explain'].includes(body.mode) ? body.mode : 'generate';
  const project = ownedProject(user, body.projectId);
  const system =
    mode === 'fix'
      ? 'You are a Roblox Luau debugging expert. Read the ENTIRE script first. Reply with: (1) the actual cause of the bug, quoting the offending lines; (2) the minimal fix; (3) one fenced ```lua block containing the COMPLETE corrected script; (4) one line stating exactly where the script belongs in Studio. Never rewrite working systems unrelated to the bug.'
      : mode === 'explain'
        ? 'You are a Roblox Luau expert. Explain the script clearly and concisely, section by section, and call out any bugs or risks. Finish with a short "Where this belongs" line. Do not rewrite the script unless it is broken.'
        : 'You are a Roblox Luau expert. Produce a complete, production-quality script. Reply with one short explanation, then one fenced ```lua block containing the full script, then one line stating exactly where it belongs in Studio (e.g. ServerScriptService.ZombieAI). Use modern APIs, server-side validation for RemoteEvents, and no deprecated functions.';
  try {
    const reply = await providers.chatComplete({
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: `${project ? `Project: ${project.name}\n` : ''}${prompt}` },
      ],
      temperature: mode === 'fix' ? 0.2 : 0.5,
      maxTokens: 8000,
    });
    const code = extractCode(reply.text);
    const name = str(body.name, 80) || `${mode === 'fix' ? 'Fixed' : 'Generated'} script ${new Date().toLocaleTimeString()}`;
    const asset = createAsset(user, {
      projectId: project?.id || null,
      name,
      category: 'script',
      kind: 'text',
      mime: 'text/plain; charset=utf-8',
      buffer: Buffer.from(code, 'utf8'),
      ext: '.lua',
      meta: { prompt, mode, explanation: reply.text, model: reply.model, provider: reply.provider, formats: ['lua'] },
    });
    res.json({ asset: assetFull(asset), explanation: reply.text, code });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message, code: err.code || 'script_error', detail: err.detail || '' });
  }
});

/* ------------------------------------------------------------------ */
/* Templates, skills, providers                                        */
/* ------------------------------------------------------------------ */

router.get('/templates', requireAuth, (req, res) => {
  res.json({ templates: templateCatalog(), imagePresets: IMAGE_PRESETS, modelCategories: MODEL_CATEGORIES });
});

router.get('/templates/:kind/:id', requireAuth, (req, res) => {
  const { kind, id } = req.params;
  if (kind === 'model') {
    const model = buildModelTemplate(id);
    if (!model) return res.status(404).json({ error: 'Template not found.' });
    return res.json({ model });
  }
  if (kind === 'ui') {
    const ui = buildUiTemplate(id);
    if (!ui) return res.status(404).json({ error: 'Template not found.' });
    return res.json({ ui });
  }
  if (kind === 'animation') {
    const rig = req.query.rig === 'R6' ? 'R6' : 'R15';
    const anim = buildAnimationTemplate(id, rig);
    if (!anim) return res.status(404).json({ error: 'Template not found.' });
    return res.json({ animation: anim });
  }
  if (kind === 'game') {
    const game = buildGameTemplate(id, str(req.query.project, 60) || 'RoForgeGame');
    if (!game) return res.status(404).json({ error: 'Template not found.' });
    return res.json({ game });
  }
  res.status(404).json({ error: 'Unknown template kind.' });
});

router.get('/skills', requireAuth, (req, res) => {
  const custom = db.filter('skills', (s) => s.userId === req.user.id);
  res.json({ skills: skillCatalog(custom), custom });
});

router.post('/skills', requireAuth, (req, res) => {
  const body = req.body || {};
  const name = str(body.name, 60).trim();
  const instructions = str(body.instructions, 8000).trim();
  if (!name || !instructions) return res.status(400).json({ error: 'A skill needs a name and instructions.' });
  const skill = {
    id: `custom-${db.id('skill')}`,
    userId: req.user.id,
    name,
    category: str(body.category, 40) || 'Custom',
    description: str(body.description, 200),
    instructions,
    keywords: Array.isArray(body.keywords)
      ? body.keywords.slice(0, 20).map((k) => str(k, 30))
      : String(body.keywords || '')
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean)
          .slice(0, 20),
    createdAt: now(),
  };
  db.insert('skills', skill);
  res.json({ skill });
});

router.delete('/skills/:id', requireAuth, (req, res) => {
  const removed = db.remove('skills', (s) => s.id === req.params.id && s.userId === req.user.id);
  res.json({ ok: Boolean(removed) });
});

router.get('/providers', requireAuth, (req, res) => {
  res.json({ providers: providers.providerStatus(), studio: studio.statusFor(req.user.id) });
});

/* ------------------------------------------------------------------ */
/* Roblox Studio bridge                                                */
/* ------------------------------------------------------------------ */

router.get('/studio/status', requireAuth, (req, res) => {
  res.json({
    studio: studio.statusFor(req.user.id),
    pending: studio.pendingApprovals(req.user.id),
    calls: studio.recentCalls(req.user.id, 20),
  });
});

router.post('/studio/token', requireAuth, (req, res) => {
  studio.revokeBridgeTokens(req.user.id);
  const { token, record } = studio.createBridgeToken(req.user.id);
  res.json({
    token,
    expiresAt: record.expiresAt,
    bridgeCommand: `ROFORGE_SERVER=${req.protocol}://${req.get('host')} ROFORGE_TOKEN=${token} node roforge-bridge.mjs`,
  });
});

router.delete('/studio/token', requireAuth, (req, res) => {
  studio.revokeBridgeTokens(req.user.id);
  res.json({ ok: true });
});

router.get('/studio/calls', requireAuth, (req, res) => {
  res.json({
    calls: studio.recentCalls(req.user.id, 40),
    pending: studio.pendingApprovals(req.user.id),
    studio: studio.statusFor(req.user.id),
  });
});

router.post('/studio/call', requireAuth, async (req, res) => {
  const name = str(req.body?.name, 120);
  if (!name) return res.status(400).json({ error: 'A Studio tool name is required.' });
  const outcome = await studio.callTool({
    userId: req.user.id,
    name,
    args: req.body?.args && typeof req.body.args === 'object' ? req.body.args : {},
    autoApprove: Boolean(req.body?.approve),
    timeoutMs: Math.min(Math.max(Number(req.body?.timeoutMs) || 60000, 5000), 120000),
  });
  res.json({ outcome, studio: studio.statusFor(req.user.id) });
});

router.post('/studio/calls/:id/approve', requireAuth, (req, res) => {
  const call = studio.approveCall({ userId: req.user.id, callId: req.params.id });
  if (!call) return res.status(404).json({ error: 'Operation not found.' });
  res.json({ call });
});

router.post('/studio/calls/:id/deny', requireAuth, (req, res) => {
  const call = studio.denyCall({ userId: req.user.id, callId: req.params.id });
  if (!call) return res.status(404).json({ error: 'Operation not found.' });
  res.json({ call });
});

router.get('/studio/bridge/download', requireAuth, (req, res) => {
  const file = path.join(__dirname, 'bridge', 'roforge-bridge.mjs');
  if (!fs.existsSync(file)) return res.status(404).json({ error: 'Bridge source is unavailable.' });
  res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="roforge-bridge.mjs"');
  res.send(fs.readFileSync(file));
});

/* Bridge-facing endpoints authenticate with the bridge token, not a cookie. */
function bridgeAuth(req, res) {
  const token = str(req.body?.token || req.query?.token, 200);
  const record = studio.findTokenBySecret(token);
  if (!record) {
    res.status(401).json({ error: 'Invalid or expired bridge token. Create a new token in RoForge → Roblox Studio.' });
    return null;
  }
  return record;
}

router.post('/studio/bridge/register', (req, res) => {
  const record = bridgeAuth(req, res);
  if (!record) return;
  const sessionId = studio.registerBridge(record, req.body || {});
  res.json({ sessionId, ok: true, serverTime: now() });
});

router.post('/studio/bridge/heartbeat', (req, res) => {
  const record = bridgeAuth(req, res);
  if (!record) return;
  studio.registerBridge(record, req.body || {});
  res.json({ ok: true, serverTime: now() });
});

router.get('/studio/bridge/queue', async (req, res) => {
  const record = bridgeAuth(req, res);
  if (!record) return;
  studio.touchToken(record);
  const waitMs = Math.min(Math.max(Number(req.query.wait) || 20000, 1000), 25000);
  const calls = await studio.queueForBridge(record, waitMs);
  res.json({ calls, serverTime: now() });
});

router.post('/studio/bridge/result', (req, res) => {
  const record = bridgeAuth(req, res);
  if (!record) return;
  const ok = studio.submitResult(record, str(req.body?.callId, 80), {
    result: req.body?.result ?? null,
    error: req.body?.error ? str(req.body.error, 2000) : null,
  });
  res.json({ ok });
});

router.post('/studio/bridge/error', (req, res) => {
  const record = bridgeAuth(req, res);
  if (!record) return;
  record.lastError = str(req.body?.error, 500);
  record.lastSeen = now();
  db.save();
  res.json({ ok: true });
});

router.get('/health', (req, res) => {
  res.json({ ok: true, app: 'RoForge', time: now() });
});

export default router;
