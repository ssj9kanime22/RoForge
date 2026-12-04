// RoForge API client — all requests go to the same-origin Express API.

async function parse(res) {
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }
  if (!res.ok) {
    const err = new Error((data && data.error) || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

const base = '/api';

export const api = {
  get(path) {
    return fetch(base + path, { credentials: 'same-origin', headers: { Accept: 'application/json' } }).then(parse);
  },
  post(path, body) {
    return fetch(base + path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body || {}),
    }).then(parse);
  },
  patch(path, body) {
    return fetch(base + path, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body || {}),
    }).then(parse);
  },
  del(path) {
    return fetch(base + path, { method: 'DELETE', credentials: 'same-origin', headers: { Accept: 'application/json' } }).then(parse);
  },
};

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read that file'));
    reader.readAsDataURL(file);
  });
}

export function fileToText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read that file'));
    reader.readAsText(file);
  });
}

/** Grab evenly spaced frames from a video file so the AI can actually see it. */
export async function extractVideoFrames(file, count = 4) {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out reading that video')), 15000);
    video.onloadedmetadata = () => {
      clearTimeout(timer);
      resolve();
    };
    video.onerror = () => {
      clearTimeout(timer);
      reject(new Error('That video format could not be decoded by the browser'));
    };
  });

  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
  if (!duration) throw new Error('That video has no readable duration');

  const canvas = document.createElement('canvas');
  const maxW = 960;
  const scale = Math.min(1, maxW / (video.videoWidth || maxW));
  canvas.width = Math.max(2, Math.round((video.videoWidth || 960) * scale));
  canvas.height = Math.max(2, Math.round((video.videoHeight || 540) * scale));
  const ctx = canvas.getContext('2d');
  const frames = [];

  for (let i = 0; i < count; i += 1) {
    const t = Math.min(duration - 0.05, (duration * (i + 0.5)) / count);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out grabbing a video frame')), 10000);
      video.onseeked = () => {
        clearTimeout(timer);
        resolve();
      };
      video.currentTime = Math.max(0, t);
    });
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    frames.push({ at: t, dataUrl: canvas.toDataURL('image/jpeg', 0.82) });
  }

  URL.revokeObjectURL(url);
  return frames;
}

/** Upload a file to the project. Returns the created asset record. */
export async function uploadFile(file, { projectId, kind } = {}) {
  const name = file.name || 'upload';
  const mime = file.type || '';
  const lower = name.toLowerCase();

  const isImage = mime.startsWith('image/');
  const isVideo = mime.startsWith('video/');
  const isText = /\.(lua|luau|txt|md|json|js|ts|tsx|jsx|py|rbxml|rbxmx|xml|obj|mtl|glsl|csv|yml|yaml|html|css)$/.test(lower) || mime.startsWith('text/');

  if (isVideo) {
    const frames = await extractVideoFrames(file, 4);
    const created = [];
    for (let i = 0; i < frames.length; i += 1) {
      const f = frames[i];
      const asset = await api.post('/assets', {
        projectId,
        name: `${name} — frame ${i + 1} @ ${f.at.toFixed(1)}s`,
        kind: kind || 'image',
        category: 'video-frame',
        mime: 'image/jpeg',
        dataUrl: f.dataUrl,
        meta: { sourceVideo: name, atSeconds: f.at },
      });
      created.push(asset);
    }
    return {
      video: true,
      frames: created,
      primary: created[0] || null,
      note: `Video "${name}" analysed as ${created.length} frames`,
    };
  }

  if (isImage) {
    const dataUrl = await fileToDataUrl(file);
    const asset = await api.post('/assets', {
      projectId,
      name,
      kind: kind || 'image',
      category: 'upload',
      mime: mime || 'image/png',
      dataUrl,
      meta: { bytes: file.size },
    });
    return { video: false, asset, primary: asset };
  }

  if (isText) {
    const text = await fileToText(file);
    const asset = await api.post('/assets', {
      projectId,
      name,
      kind: kind || (/\.(lua|luau)$/.test(lower) ? 'script' : 'file'),
      category: 'upload',
      mime: mime || 'text/plain',
      text,
      meta: { bytes: file.size, ext: lower.split('.').pop() },
    });
    return { video: false, asset, primary: asset };
  }

  // Binary fallback — keep the bytes so the user can still download them.
  const dataUrl = await fileToDataUrl(file);
  const asset = await api.post('/assets', {
    projectId,
    name,
    kind: 'file',
    category: 'upload',
    mime: mime || 'application/octet-stream',
    dataUrl,
    meta: { bytes: file.size },
  });
  return { video: false, asset, primary: asset };
}

export function downloadAsset(asset, format) {
  const qs = format ? `?format=${encodeURIComponent(format)}` : '';
  const a = document.createElement('a');
  a.href = `/api/assets/${asset.id}/download${qs}`;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function downloadUrl(pathname, filename) {
  const a = document.createElement('a');
  a.href = pathname;
  if (filename) a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function downloadText(text, filename, mime = 'text/plain') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Stream a chat completion. Server sends SSE frames:
 *   event: delta   {text}
 *   event: tool    {name, status, ok, result|error, args}
 *   event: status  {message}
 *   event: done    {message, conversation, usage}
 *   event: error   {error}
 */
export async function streamChat(payload, handlers = {}, signal) {
  const res = await fetch('/api/chat', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok || !res.body) {
    let msg = `Chat failed (${res.status})`;
    try {
      const data = await res.json();
      if (data && data.error) msg = data.error;
    } catch {
      /* keep default */
    }
    throw new Error(msg);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let idx = buffer.indexOf('\n\n');
    while (idx !== -1) {
      const raw = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      let event = 'message';
      const dataLines = [];
      for (const line of raw.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
      }
      if (dataLines.length) {
        let parsed = null;
        try {
          parsed = JSON.parse(dataLines.join('\n'));
        } catch {
          parsed = { raw: dataLines.join('\n') };
        }
        if (handlers[event]) handlers[event](parsed);
        else if (handlers.onEvent) handlers.onEvent(event, parsed);
      }
      idx = buffer.indexOf('\n\n');
    }
  }
  if (handlers.close) handlers.close();
}

export const TOOL_IDS = [
  'home',
  'chat',
  'thumbnail',
  'icon',
  'gamepass',
  'model',
  'weapon',
  'map',
  'ui',
  'script',
  'animation',
  'texture',
  'character',
  'pet',
  'assets',
  'templates',
  'studio',
  'projects',
  'settings',
];
