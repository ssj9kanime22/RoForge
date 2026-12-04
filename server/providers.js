/**
 * Provider registry for RoForge.
 *
 * Every generation capability goes through this module so the frontend never
 * talks to a vendor directly and providers can be swapped with env changes.
 *
 * Supported today:
 *  - OpenAI-compatible chat/vision/images  (OPENAI_API_KEY, OPENAI_BASE_URL)
 *  - Anthropic Messages API (chat + vision, no tool-calling loop)
 *
 * Nothing here ever fakes output: when a provider is missing we throw a
 * ProviderError the UI renders as an honest, actionable message.
 */

export class ProviderError extends Error {
  constructor(message, { code = 'provider_error', status = 400, detail = '' } = {}) {
    super(message);
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

const env = (key) => (process.env[key] || '').trim();

export function resolveChatProvider() {
  if (env('OPENAI_API_KEY')) {
    return {
      id: 'openai',
      label: 'OpenAI-compatible API',
      apiKey: env('OPENAI_API_KEY'),
      baseUrl: env('OPENAI_BASE_URL') || 'https://api.openai.com/v1',
      model: env('CHAT_MODEL') || 'gpt-4.1-mini',
      supportsTools: true,
    };
  }
  if (env('ANTHROPIC_API_KEY')) {
    return {
      id: 'anthropic',
      label: 'Anthropic Messages API',
      apiKey: env('ANTHROPIC_API_KEY'),
      baseUrl: env('ANTHROPIC_BASE_URL') || 'https://api.anthropic.com',
      model: env('CHAT_MODEL') || 'claude-sonnet-4-5',
      supportsTools: false,
    };
  }
  return null;
}

export function resolveImageProvider() {
  if (env('OPENAI_API_KEY')) {
    return {
      id: 'openai',
      label: 'OpenAI-compatible images',
      apiKey: env('OPENAI_API_KEY'),
      baseUrl: env('OPENAI_BASE_URL') || 'https://api.openai.com/v1',
      model: env('IMAGE_MODEL') || 'gpt-image-1',
    };
  }
  return null;
}

export function providerStatus() {
  const chat = resolveChatProvider();
  const image = resolveImageProvider();
  return {
    chat: chat
      ? { configured: true, provider: chat.label, model: chat.model, tools: chat.supportsTools }
      : {
          configured: false,
          provider: null,
          model: null,
          hint: 'Add OPENAI_API_KEY (or ANTHROPIC_API_KEY for chat/vision) in Settings → Environment variables.',
        },
    image: image
      ? { configured: true, provider: image.label, model: image.model }
      : {
          configured: false,
          provider: null,
          model: null,
          hint: 'Add OPENAI_API_KEY to enable AI image generation. The local compositor still works without it.',
        },
  };
}

function withTimeout(ms = 120000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, done: () => clearTimeout(timer) };
}

/* ------------------------------------------------------------------ */
/* Chat                                                                */
/* ------------------------------------------------------------------ */

function toOpenAIMessages(messages) {
  return messages.map((m) => {
    if (m.role === 'tool') {
      return { role: 'tool', tool_call_id: m.toolCallId, content: String(m.content ?? '') };
    }
    if (m.role === 'assistant' && m.toolCalls?.length) {
      return {
        role: 'assistant',
        content: m.content || '',
        tool_calls: m.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: { name: tc.name, arguments: JSON.stringify(tc.args || {}) },
        })),
      };
    }
    if (Array.isArray(m.content)) {
      return {
        role: m.role,
        content: m.content.map((part) => {
          if (part.type === 'image' && part.dataUrl) {
            return { type: 'image_url', image_url: { url: part.dataUrl } };
          }
          return { type: 'text', text: String(part.text || '') };
        }),
      };
    }
    return { role: m.role, content: String(m.content ?? '') };
  });
}

function toAnthropicMessages(messages) {
  const out = [];
  for (const m of messages) {
    if (m.role === 'system' || m.role === 'tool') continue;
    const role = m.role === 'assistant' ? 'assistant' : 'user';
    if (Array.isArray(m.content)) {
      out.push({
        role,
        content: m.content.map((part) => {
          if (part.type === 'image' && part.dataUrl) {
            const match = /^data:([^;]+);base64,(.*)$/s.exec(part.dataUrl);
            if (match) {
              return {
                type: 'image',
                source: { type: 'base64', media_type: match[1], data: match[2] },
              };
            }
          }
          return { type: 'text', text: String(part.text || '') };
        }),
      });
    } else {
      out.push({ role, content: String(m.content ?? '') });
    }
  }
  return out;
}

/**
 * Non-streaming chat completion (used when tool-calling or JSON output is needed).
 * Returns { text, toolCalls, raw }
 */
export async function chatComplete({ messages, tools = [], temperature = 0.7, maxTokens = 4096 }) {
  const provider = resolveChatProvider();
  if (!provider) {
    throw new ProviderError(
      'No AI provider is configured, so RoForge AI cannot answer yet. Add OPENAI_API_KEY (or ANTHROPIC_API_KEY) in Settings → Environment variables, then retry.',
      { code: 'no_provider' },
    );
  }
  const system = messages.find((m) => m.role === 'system')?.content;
  const rest = messages.filter((m) => m.role !== 'system');
  const t = withTimeout();
  try {
    if (provider.id === 'anthropic') {
      const res = await fetch(`${provider.baseUrl}/v1/messages`, {
        method: 'POST',
        signal: t.signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': provider.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: provider.model,
          max_tokens: maxTokens,
          temperature,
          system: typeof system === 'string' ? system : '',
          messages: toAnthropicMessages(rest),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new ProviderError(
          `The AI provider rejected the request (${res.status}).`,
          { code: 'provider_http', status: 502, detail: JSON.stringify(json).slice(0, 600) },
        );
      }
      const text = (json.content || [])
        .filter((c) => c.type === 'text')
        .map((c) => c.text)
        .join('');
      return { text, toolCalls: [], model: provider.model, provider: provider.label };
    }

    const body = {
      model: provider.model,
      messages: toOpenAIMessages([{ role: 'system', content: system || '' }, ...rest]),
      temperature,
      max_tokens: maxTokens,
    };
    if (tools.length) {
      body.tools = tools.map((tool) => ({
        type: 'function',
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters || { type: 'object', properties: {} },
        },
      }));
      body.tool_choice = 'auto';
    }
    const res = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      signal: t.signal,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ProviderError(`The AI provider rejected the request (${res.status}).`, {
        code: 'provider_http',
        status: 502,
        detail: JSON.stringify(json).slice(0, 600),
      });
    }
    const choice = json.choices?.[0]?.message || {};
    const toolCalls = (choice.tool_calls || []).map((tc) => {
      let args = {};
      try {
        args = JSON.parse(tc.function?.arguments || '{}');
      } catch {
        args = { _raw: tc.function?.arguments };
      }
      return { id: tc.id, name: tc.function?.name, args };
    });
    return { text: choice.content || '', toolCalls, model: provider.model, provider: provider.label };
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    throw new ProviderError(
      err.name === 'AbortError'
        ? 'The AI provider took too long to respond. Try again with a shorter request.'
        : `Could not reach the AI provider: ${err.message}`,
      { code: 'provider_unreachable', status: 502 },
    );
  } finally {
    t.done();
  }
}

/**
 * Streaming chat completion. onDelta(text) is called for each chunk.
 * Returns { text, model, provider }.
 */
export async function chatStream({ messages, temperature = 0.7, maxTokens = 4096, onDelta, signal }) {
  const provider = resolveChatProvider();
  if (!provider) {
    throw new ProviderError(
      'No AI provider is configured, so RoForge AI cannot answer yet. Add OPENAI_API_KEY (or ANTHROPIC_API_KEY) in Settings → Environment variables, then retry.',
      { code: 'no_provider' },
    );
  }
  const system = messages.find((m) => m.role === 'system')?.content;
  const rest = messages.filter((m) => m.role !== 'system');
  const timeout = withTimeout(180000);
  try {
    let url;
    let headers;
    let body;
    if (provider.id === 'anthropic') {
      url = `${provider.baseUrl}/v1/messages`;
      headers = {
        'content-type': 'application/json',
        'x-api-key': provider.apiKey,
        'anthropic-version': '2023-06-01',
      };
      body = {
        model: provider.model,
        max_tokens: maxTokens,
        temperature,
        stream: true,
        system: typeof system === 'string' ? system : '',
        messages: toAnthropicMessages(rest),
      };
    } else {
      url = `${provider.baseUrl}/chat/completions`;
      headers = {
        'content-type': 'application/json',
        authorization: `Bearer ${provider.apiKey}`,
      };
      body = {
        model: provider.model,
        temperature,
        max_tokens: maxTokens,
        stream: true,
        messages: toOpenAIMessages([{ role: 'system', content: system || '' }, ...rest]),
      };
    }
    const res = await fetch(url, {
      method: 'POST',
      signal: signal || timeout.signal,
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok || !res.body) {
      const detail = await res.text().catch(() => '');
      throw new ProviderError(`The AI provider rejected the request (${res.status}).`, {
        code: 'provider_http',
        status: 502,
        detail: detail.slice(0, 600),
      });
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let text = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        let json;
        try {
          json = JSON.parse(payload);
        } catch {
          continue;
        }
        let delta = '';
        if (provider.id === 'anthropic') {
          if (json.type === 'content_block_delta' && json.delta?.text) delta = json.delta.text;
        } else {
          delta = json.choices?.[0]?.delta?.content || '';
        }
        if (delta) {
          text += delta;
          onDelta?.(delta);
        }
      }
    }
    return { text, model: provider.model, provider: provider.label };
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    if (err.name === 'AbortError') {
      throw new ProviderError('Generation stopped.', { code: 'aborted', status: 499 });
    }
    throw new ProviderError(`Could not reach the AI provider: ${err.message}`, {
      code: 'provider_unreachable',
      status: 502,
    });
  } finally {
    timeout.done();
  }
}

/* ------------------------------------------------------------------ */
/* Images                                                              */
/* ------------------------------------------------------------------ */

/** Map a requested canvas to the closest supported provider size. */
export function providerImageSize(width, height) {
  const ratio = width / height;
  if (ratio > 1.2) return '1536x1024';
  if (ratio < 0.83) return '1024x1536';
  return '1024x1024';
}

export async function generateImages({ prompt, count = 1, size = '1024x1024', referenceImages = [] }) {
  const provider = resolveImageProvider();
  if (!provider) {
    throw new ProviderError(
      'AI image generation needs an image provider. Add OPENAI_API_KEY in Settings → Environment variables, or switch the engine to "Local compositor" to build a composition without a model.',
      { code: 'no_image_provider' },
    );
  }
  const t = withTimeout(180000);
  try {
    if (referenceImages.length) {
      // Image editing / reference-guided generation.
      const form = new FormData();
      form.append('model', provider.model);
      form.append('prompt', prompt);
      form.append('n', String(Math.min(Math.max(count, 1), 4)));
      form.append('size', size);
      referenceImages.slice(0, 4).forEach((ref, i) => {
        const match = /^data:([^;]+);base64,(.*)$/s.exec(ref.dataUrl || '');
        if (!match) return;
        const bytes = Buffer.from(match[2], 'base64');
        form.append('image[]', new Blob([bytes], { type: match[1] }), `reference-${i}.png`);
      });
      const res = await fetch(`${provider.baseUrl}/images/edits`, {
        method: 'POST',
        signal: t.signal,
        headers: { authorization: `Bearer ${provider.apiKey}` },
        body: form,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new ProviderError(`Image provider rejected the reference edit (${res.status}).`, {
          code: 'provider_http',
          status: 502,
          detail: JSON.stringify(json).slice(0, 600),
        });
      }
      return (json.data || []).map((d) => ({
        b64: d.b64_json,
        url: d.url,
        revisedPrompt: d.revised_prompt,
        model: provider.model,
      }));
    }
    const res = await fetch(`${provider.baseUrl}/images/generations`, {
      method: 'POST',
      signal: t.signal,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify({
        model: provider.model,
        prompt,
        n: Math.min(Math.max(count, 1), 4),
        size,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ProviderError(`Image provider rejected the request (${res.status}).`, {
        code: 'provider_http',
        status: 502,
        detail: JSON.stringify(json).slice(0, 600),
      });
    }
    return (json.data || []).map((d) => ({
      b64: d.b64_json,
      url: d.url,
      revisedPrompt: d.revised_prompt,
      model: provider.model,
    }));
  } catch (err) {
    if (err instanceof ProviderError) throw err;
    throw new ProviderError(`Could not reach the image provider: ${err.message}`, {
      code: 'provider_unreachable',
      status: 502,
    });
  } finally {
    t.done();
  }
}

/** Download a provider image URL server-side so assets stay self-hosted. */
export async function fetchImageAsBase64(url) {
  const res = await fetch(url);
  if (!res.ok) throw new ProviderError('Could not download the generated image.', { status: 502 });
  const buf = Buffer.from(await res.arrayBuffer());
  const mime = res.headers.get('content-type') || 'image/png';
  return `data:${mime};base64,${buf.toString('base64')}`;
}
