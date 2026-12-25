import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let envCache;

function readHermesEnv() {
  if (envCache) return envCache;
  const values = {};
  try {
    const file = path.join(os.homedir(), '.hermes', '.env');
    if (fs.existsSync(file)) {
      for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eq = trimmed.indexOf('=');
        if (eq <= 0) continue;
        let value = trimmed.slice(eq + 1).trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1);
        }
        values[trimmed.slice(0, eq).trim()] = value;
      }
    }
  } catch {
    // The env file is optional; process.env remains a valid source.
  }
  envCache = values;
  return values;
}

export function envValue(name) {
  const fromProcess = process.env[name];
  if (fromProcess) return fromProcess;
  const fromFile = readHermesEnv()[name];
  if (fromFile) {
    process.env[name] = fromFile;
    return fromFile;
  }
  return '';
}

export function providerStatus() {
  return {
    llm: {
      ready: Boolean(envValue('DEEPSEEK_API_KEY')),
      label: 'DeepSeek',
      detail: '根据创意写口播、分镜与发布文案',
    },
    tts: {
      ready: Boolean(envValue('OPENROUTER_API_KEY')),
      label: 'Fish Audio / OpenRouter',
      detail: '固定音色、克隆声音与声音预览',
    },
  };
}

export function parseJsonLoose(text) {
  let value = String(text || '').trim();
  value = value.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(value);
  } catch {
    const first = value.indexOf('{');
    const last = value.lastIndexOf('}');
    if (first >= 0 && last > first) {
      return JSON.parse(value.slice(first, last + 1));
    }
    throw new Error('模型返回的不是有效 JSON');
  }
}

/**
 * Call the configured DeepSeek chat endpoint with a strict JSON response.
 * Errors are made readable for the workbench UI, without leaking credentials.
 */
export async function deepseekJson({ system, user, temperature = 0.45, maxTokens = 3200, timeoutMs = 120000 }) {
  const key = envValue('DEEPSEEK_API_KEY');
  if (!key) throw new Error('未配置 DEEPSEEK_API_KEY，暂时无法使用 AI 写稿与主题生成（仍可粘贴完整口播稿）。');
  const base = (envValue('DEEPSEEK_BASE_URL') || 'https://api.deepseek.com').replace(/\/+$/, '');
  const model = envValue('DEEPSEEK_MODEL') || 'deepseek-flash';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        temperature,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        ...(/flash/i.test(model) ? { thinking: { type: 'disabled' } } : {}),
        stream: false,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timer);
    if (error && error.name === 'AbortError') throw new Error('AI 请求超时，请稍后重试。');
    throw new Error(`AI 请求失败：${error.message}`);
  }
  clearTimeout(timer);
  const raw = await response.text();
  if (!response.ok) {
    throw new Error(`AI 请求失败（${response.status}）：${raw.slice(0, 300)}`);
  }
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new Error('AI 服务返回的响应格式异常。');
  }
  const text = payload?.choices?.[0]?.message?.content;
  if (!text) throw new Error('AI 服务没有返回内容。');
  try {
    return parseJsonLoose(text);
  } catch {
    throw new Error('AI 返回的内容无法解析为 JSON，请重试。');
  }
}
