import { useStore, type LlmProvider, type Settings } from '../store';
import { llmEndpoint } from './providers';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export class AiError extends Error {}

/** Other free Groq models with their own separate quota – used when the chosen one hits its daily limit. */
const GROQ_FALLBACKS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b'];
/** Each Gemini model has its own free daily quota: when one is used up (or retired), the next one answers. */
const GEMINI_FALLBACKS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class NetworkError extends AiError {}
/** The model did not answer in time (a "thinking" model stuck on a long task, or a lost connection). */
class TimeoutError extends NetworkError {}

/** One request may take this long; then the next model / provider gets the task. */
export const REQUEST_TIMEOUT_MS = 100_000;

async function post(baseUrl: string, headers: Record<string, string>, body: Record<string, unknown>, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
  // a dropped connection (or a gateway error page without CORS headers) surfaces as "Failed to fetch": retry before giving up
  for (let attempt = 0; ; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(`${baseUrl}/chat/completions`, { method: 'POST', headers, body: JSON.stringify(body), signal: ctrl.signal });
    } catch (e) {
      if (ctrl.signal.aborted) throw new TimeoutError(`Модель не ответила за ${Math.round(timeoutMs / 1000)} с.`);
      if (attempt >= 1) throw new NetworkError(`Сеть недоступна или сервер не ответил (${(e as Error).message}).`);
      await sleep(1500);
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Primary provider first; if it is unreachable or out of quota, the other free provider whose key is saved. */
/**
 * `timeoutMs` per model: a live conversation must not wait 100 s for one model –
 * with a short limit a slow or rate-limited model is skipped at once for the next one.
 */
async function request(
  messages: ChatMessage[],
  json: boolean,
  temperature: number,
  effort: 'low' | 'medium' = 'low',
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<string> {
  const s = useStore.getState().settings;
  const started = Date.now();
  try {
    return await requestWith(s, messages, json, temperature, effort, timeoutMs);
  } catch (e) {
    const status = (e as { status?: number }).status ?? 0;
    const retryable = e instanceof NetworkError || (e as { quota?: boolean }).quota || (e as { empty?: boolean }).empty || status >= 500;
    const alt: LlmProvider | null = s.llmProvider === 'groq' ? 'gemini' : s.llmProvider === 'gemini' ? 'groq' : null;
    // after a long wait the learner is better served by an error than by another few minutes of waiting
    if (!retryable || !alt || !s.keys[alt] || Date.now() - started > 2 * timeoutMs) {
      if (e instanceof TimeoutError) throw new AiError(`${e.message} Попробуйте ещё раз или выберите в «Настройках» более быструю модель.`);
      if (e instanceof NetworkError)
        throw new AiError(
          `${e.message} Проверьте интернет и попробуйте ещё раз. Если повторяется — отключите для сайта блокировщики рекламы/VPN или добавьте в «Настройках» второй ключ (Groq или Gemini): приложение будет переключаться на него автоматически.`,
        );
      throw e;
    }
    return requestWith({ ...s, llmProvider: alt, llmModel: '' }, messages, json, temperature, effort, timeoutMs);
  }
}

async function requestWith(
  s: Settings,
  messages: ChatMessage[],
  json: boolean,
  temperature: number,
  effort: 'low' | 'medium',
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<string> {
  const interactive = timeoutMs < REQUEST_TIMEOUT_MS;
  const { baseUrl, key, model } = llmEndpoint(s);
  if (!baseUrl) throw new AiError('Не настроен адрес API. Откройте «Настройки».');
  if (!key && s.llmProvider !== 'custom') throw new AiError('Не указан API-ключ. Откройте «Настройки» и добавьте бесплатный ключ.');

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;
  if (s.llmProvider === 'openrouter') {
    headers['HTTP-Referer'] = location.origin;
    headers['X-Title'] = 'Deutsch Trainer';
  }

  const started = Date.now();
  const models =
    s.llmProvider === 'groq'
      ? [model, ...GROQ_FALLBACKS.filter((m) => m !== model)]
      : s.llmProvider === 'gemini'
        ? [model, ...GEMINI_FALLBACKS.filter((m) => m !== model)]
        : [model];
  let waited = false;
  let lowered = false;
  const noEffort = new Set<string>();
  let curEffort = effort;
  for (let i = 0; i < models.length; i++) {
    const m = models[i];
    // room for the answer after the model's "thinking" (reasoning models spend tokens before they write)
    const body: Record<string, unknown> = { model: m, messages, temperature };
    // only for models known to allow long answers (others reject a too large max_tokens)
    if (m.startsWith('openai/gpt-oss') || m.startsWith('gemini-')) body.max_tokens = 16000;
    if (json) body.response_format = { type: 'json_object' };
    // gpt-oss "thinks" before answering; low effort saves tokens (= free quota) and time
    if (m.startsWith('openai/gpt-oss')) body.reasoning_effort = curEffort;
    // Gemini thinks at full depth by default, which makes a writing check take minutes: limit it
    if (m.startsWith('gemini-') && !noEffort.has(m)) body.reasoning_effort = curEffort;

    let res: Response;
    try {
      res = await post(baseUrl, headers, body, timeoutMs);
    } catch (e) {
      if (e instanceof NetworkError && i + 1 < models.length && Date.now() - started < 1.5 * Math.max(timeoutMs, REQUEST_TIMEOUT_MS)) continue;
      throw e;
    }
    if (res.status >= 500 && i + 1 < models.length) continue;
    if (res.ok) {
      const data = await res.json();
      const content: string | undefined = data?.choices?.[0]?.message?.content;
      if (content?.trim()) return content;
      // empty answer (the model used up its tokens thinking, or was cut off): think less, then try another model
      if (m.startsWith('openai/gpt-oss') && curEffort !== 'low' && !lowered) {
        lowered = true;
        curEffort = 'low';
        i--;
        continue;
      }
      if (i + 1 < models.length) continue;
      throw Object.assign(new AiError('Модель вернула пустой ответ. Попробуйте ещё раз через минуту.'), { empty: true });
    }
    const text = await res.text().catch(() => '');
    // a model that does not accept the thinking limit: same model again without it
    if (res.status === 400 && 'reasoning_effort' in body && /reasoning|thinking/i.test(text) && !noEffort.has(m)) {
      noEffort.add(m);
      i--;
      continue;
    }
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get('retry-after') ?? 0);
      // per-minute limit: wait briefly and retry the same model once (in a live conversation the next model answers at once)
      if (!waited && retryAfter > 0 && retryAfter <= (interactive && i + 1 < models.length ? 0 : 30)) {
        waited = true;
        await sleep(retryAfter * 1000 + 300);
        i--;
        continue;
      }
      // daily limit of this model: try the next free model
      if (i + 1 < models.length) continue;
      throw Object.assign(new AiError('Дневной лимит бесплатного тарифа исчерпан для всех моделей (429). Он восстановится в течение суток.'), { quota: true });
    }
    if (res.status === 401 || res.status === 403) throw new AiError(`Ключ API не принят (${res.status}). Проверьте ключ в настройках.`);
    // model removed/unavailable on this plan: try the next one
    if ((res.status === 404 || /model_not_found|does not exist|decommissioned/i.test(text)) && i + 1 < models.length) continue;
    const err = new AiError(`Ошибка API ${res.status}: ${text.slice(0, 300)}`);
    (err as AiError & { status?: number }).status = res.status;
    throw err;
  }
  throw new AiError('Нет доступной модели.');
}

export async function chat(messages: ChatMessage[], temperature = 0.7, timeoutMs?: number): Promise<string> {
  return request(messages, false, temperature, 'low', timeoutMs);
}

export function extractJson<T>(text: string): T {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as T;
    throw new AiError('Модель вернула ответ не в формате JSON. Попробуйте ещё раз.');
  }
}

/** Ask for a JSON object. Falls back to plain mode if the provider rejects response_format. */
export async function chatJson<T>(messages: ChatMessage[], temperature = 0.4, effort: 'low' | 'medium' = 'low'): Promise<T> {
  let text: string;
  try {
    text = await request(messages, true, temperature, effort);
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 400 || status === 422) text = await request(messages, false, temperature, effort);
    else throw e;
  }
  try {
    return extractJson<T>(text);
  } catch {
    // one retry, asking explicitly for JSON
    const retry = await request(
      [...messages, { role: 'assistant', content: text }, { role: 'user', content: 'Return ONLY the valid JSON object, nothing else.' }],
      false,
      0.2,
    );
    return extractJson<T>(retry);
  }
}

export async function listModels(): Promise<string[]> {
  const s = useStore.getState().settings;
  const { baseUrl, key } = llmEndpoint(s);
  const res = await fetch(`${baseUrl}/models`, { headers: key ? { Authorization: `Bearer ${key}` } : {} });
  if (!res.ok) throw new AiError(`Не удалось получить список моделей (${res.status})`);
  const data = await res.json();
  return ((data?.data ?? []) as { id: string }[]).map((m) => m.id.replace(/^models\//, '')).sort();
}
