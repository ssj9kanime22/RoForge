import fs from 'node:fs';
import { readAssetFile } from '../db.js';
import { resolveChatProvider } from '../providers.js';

const MAX_INLINE_IMAGES = 10;
const MAX_INLINE_BYTES = 7 * 1024 * 1024;
const MAX_TEXT_CHARS = 30000;

export function assetDataUrl(asset) {
  const file = readAssetFile(asset?.filename);
  if (!file) return null;
  try {
    const buf = fs.readFileSync(file);
    if (buf.length > MAX_INLINE_BYTES) return null;
    return `data:${asset.mime || 'image/png'};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

function assetText(asset) {
  const file = readAssetFile(asset?.filename);
  if (!file) return null;
  try {
    const text = fs.readFileSync(file, 'utf8');
    return text.length > MAX_TEXT_CHARS ? `${text.slice(0, MAX_TEXT_CHARS)}\n-- …truncated for context…` : text;
  } catch {
    return null;
  }
}

/**
 * Turn stored conversation messages into provider messages, inlining uploaded
 * images (vision), video frames extracted in the browser, and text/code files.
 */
export function buildProviderMessages({ conversation, assetsById }) {
  const out = [];
  const history = conversation.messages.filter((m) => m.role === 'user' || (m.role === 'assistant' && !m.error));
  let imagesUsed = 0;

  for (const m of history) {
    if (m.role === 'assistant') {
      out.push({ role: 'assistant', content: m.content || '' });
      continue;
    }
    const parts = [];
    const text = String(m.content || '').trim();
    if (text) parts.push({ type: 'text', text });

    for (const att of m.attachments || []) {
      const asset = assetsById.get(att.assetId) || att.asset;
      if (!asset) continue;
      const kind = att.kind || asset.kind;
      if (kind === 'image' && imagesUsed < MAX_INLINE_IMAGES) {
        const url = assetDataUrl(asset);
        if (url) {
          imagesUsed += 1;
          parts.push({ type: 'text', text: `\n[Attached image: ${asset.name}]` });
          parts.push({ type: 'image_url', image_url: { url } });
        } else {
          parts.push({ type: 'text', text: `\n[Attached image ${asset.name} could not be read.]` });
        }
      } else if (kind === 'video') {
        parts.push({
          type: 'text',
          text: `\n[Attached video: ${asset.name}. ${att.note || 'Frames extracted in the browser are attached as images below.'}]`,
        });
      } else if (kind === 'audio') {
        parts.push({ type: 'text', text: `\n[Attached audio: ${asset.name} — audio content is not transcribed; ask the user for a description if it matters.]` });
      } else if (kind === 'text' || /\.(lua|luau|txt|md|json|rbxmx|obj|js|ts|py)$/i.test(asset.name || '')) {
        const body = assetText(asset);
        parts.push({
          type: 'text',
          text: `\n[Attached file: ${asset.name}]\n\`\`\`\n${body ?? '(file could not be read)'}\n\`\`\``,
        });
      } else if (asset.data) {
        parts.push({
          type: 'text',
          text: `\n[Attached RoForge asset: ${asset.name} (${asset.category})]\n\`\`\`json\n${JSON.stringify(asset.data).slice(0, MAX_TEXT_CHARS)}\n\`\`\``,
        });
      } else {
        parts.push({ type: 'text', text: `\n[Attached file: ${asset.name} (${asset.mime})]` });
      }
    }

    if (!parts.length) parts.push({ type: 'text', text: '(no message text)' });
    out.push({ role: 'user', content: parts });
  }
  return out;
}

const STYLE_RULES = `
Voice and behaviour:
- You are RoForge AI, a senior Roblox developer and technical artist. Talk like a real person on a dev team: direct, specific, warm, no filler, no corporate padding.
- Never open with "Certainly" or "As an AI". Never restate the user's request as a preamble. Answer, then do.
- Ask a question only when a required detail is genuinely missing (rig type, target UI size, script location). Otherwise pick the sensible Roblox default, say which default you picked in one short line, and continue.
- For big requests, break the work into ordered steps and do them in order. Show a compact plan, not an essay.
- Preserve existing working systems. When asked for a small change, change only that; never rewrite a whole script or UI to fix one bug.
- Debugging: identify the actual cause first (quote the offending lines), explain it in one or two sentences, then give the minimal fix and the complete corrected script, plus exactly where it belongs in Studio (e.g. ServerScriptService.ZombieAI).
- Code goes in fenced blocks tagged with the language: \`\`\`lua for Luau, \`\`\`json, \`\`\`bash. Keep Luau idiomatic: services at the top, typed where useful, no deprecated APIs, RemoteEvents validated on the server.
- Be honest. Never claim you generated, saved, exported, uploaded, tested or installed something unless a tool result in this conversation proves it. If something requires Roblox Studio, a published animation ID, or a Roblox upload, say exactly that.
- Never expose API keys, tokens or private data. Never invent asset IDs or Roblox IDs.
- Keep answers as long as the task needs; no padding, no repeated summaries.
`.trim();

export function buildSystemPrompt({ user, project, skills = [], assets = [], studio, tool = 'chat', projectMemory = '' }) {
  const skillBlock = skills
    .map((s) => `### Skill: ${s.name}\n${s.instructions}`)
    .join('\n\n');

  const assetBlock = assets.length
    ? assets
        .slice(0, 40)
        .map((a) => `- ${a.name} — ${a.category}${a.width ? ` (${a.width}×${a.height})` : ''} [id ${a.id}]`)
        .join('\n')
    : 'No generated assets yet in this project.';

  const studioBlock = studio?.connected
    ? `Roblox Studio is CONNECTED through the local RoForge Bridge.
- Studio instance: ${studio.instanceName || 'unnamed'}
- Project/place: ${studio.projectName || 'unknown'}${studio.placeId ? ` (PlaceId ${studio.placeId})` : ''}
- Last successful communication: ${studio.lastSeenText || 'just now'}
- Discovered Studio tools: ${(studio.tools || []).map((t) => t.name).join(', ') || 'none reported'}
You can inspect and modify the live place with those tools. Inspect before editing (read the hierarchy / the script) and report what you created or changed, where it was placed, and any errors. Destructive operations (deleting or overwriting major systems) need the user's explicit approval — RoForge pauses those calls automatically.`
    : `Roblox Studio is NOT connected right now. You cannot inspect or modify a live place. If the user asks for Studio actions, tell them plainly that the Studio bridge is offline and point them to the Roblox Studio page to connect it — never pretend a change happened. You can still produce complete scripts, UI, models and animations they can paste into Studio.`;

  return `You are RoForge AI, the assistant inside RoForge — an AI-powered Roblox creation platform.

${STYLE_RULES}

Current context:
- Developer: ${user?.name || 'the user'}
- Active tool in the workspace: ${tool}
- Project: ${project ? `${project.name} — ${project.description || 'no description'}` : 'no project selected'}
${projectMemory ? `\nProject memory from earlier sessions:\n${projectMemory}\n` : ''}
Generated assets in this project:
${assetBlock}

Studio connection:
${studioBlock}

Specialised skills active for this request:
${skillBlock || 'General Roblox development.'}
`;
}

export function conversationTitle(text) {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return 'New conversation';
  return clean.length > 64 ? `${clean.slice(0, 61)}…` : clean;
}

export function providerSupportsTools() {
  return Boolean(resolveChatProvider()?.supportsTools);
}
