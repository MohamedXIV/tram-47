import { z } from 'zod';
import type { SocialTier } from '../sim/social';
import type {
  CharacterBelief,
  ExpressionId,
  Language,
  LocationId,
  NpcMood,
  TimeSlot,
} from '../sim/types';

export type ByokProvider = 'openai_compatible' | 'gemini';

export interface ByokSettings {
  enabled: boolean;
  provider: ByokProvider;
  apiKey: string;
  model: string;
  endpointUrl: string;
}

export const BYOK_STORAGE_KEY = 'tram47_byok_settings_v1';

export const DEFAULT_BYOK_SETTINGS: ByokSettings = {
  enabled: false,
  provider: 'gemini',
  apiKey: '',
  model: 'gemini-2.0-flash',
  endpointUrl: '',
};

export const ByokSettingsSchema = z.object({
  enabled: z.boolean(),
  provider: z.enum(['openai_compatible', 'gemini']),
  apiKey: z.string(),
  model: z.string().min(1),
  endpointUrl: z.string(),
});

export const ByokResponseSchema = z.object({
  line: z.string().min(4).max(320),
  expression: z
    .enum(['smile_warm', 'curious', 'knowing', 'encouraging'])
    .optional(),
});

/**
 * 1947 Royal-era Cairo anachronism guard.
 * Rejects post-1947 modern technology, media, or terminology if an LLM slips out of era.
 */
export const ERA_1947_FORBIDDEN_TERMS: readonly string[] = [
  'internet',
  'smartphone',
  'iphone',
  'android',
  'wifi',
  'wi-fi',
  'laptop',
  'computer',
  'email',
  'whatsapp',
  'facebook',
  'instagram',
  'tiktok',
  'youtube',
  'uber',
  'television',
  'netflix',
  'podcast',
  'metro station',
  'إنترنت',
  'انترنت',
  'موبايل',
  'آيفون',
  'واي فاي',
  'لابتوب',
  'كمبيوتر',
  'واتساب',
  'إيميل',
  'ايميل',
  'فيسبوك',
  'تيك توك',
  'تلفزيون',
  'تليفزيون',
  'أوبر',
  'سوشيال',
  'مترو الأنفاق',
] as const;

export function loadByokSettings(): ByokSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_BYOK_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BYOK_SETTINGS };
    const parsed = ByokSettingsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : { ...DEFAULT_BYOK_SETTINGS };
  } catch {
    return { ...DEFAULT_BYOK_SETTINGS };
  }
}

export function saveByokSettings(settings: ByokSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearByokSettings(): ByokSettings {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(BYOK_STORAGE_KEY);
    } catch {
      // Ignore storage errors cleanly
    }
  }
  return { ...DEFAULT_BYOK_SETTINGS };
}

/**
 * Scoped character knowledge projection:
 * Only exposes beliefs observed by the active speaker (never omniscient world state).
 */
export function projectScopedBeliefs(
  speakerId: string,
  beliefs: readonly CharacterBelief[]
): CharacterBelief[] {
  return beliefs.filter((b) => b.observerId === speakerId);
}

export interface EraValidationResult {
  valid: boolean;
  reason?: 'empty' | 'too_long' | 'anachronism' | 'language_mismatch';
  matchedTerm?: string;
}

export function validateEra1947Text(
  text: string,
  language: Language
): EraValidationResult {
  const trimmed = text.trim();
  if (trimmed.length < 4) {
    return { valid: false, reason: 'empty' };
  }
  if (trimmed.length > 320) {
    return { valid: false, reason: 'too_long' };
  }
  const lower = trimmed.toLowerCase();
  for (const term of ERA_1947_FORBIDDEN_TERMS) {
    if (lower.includes(term.toLowerCase())) {
      return { valid: false, reason: 'anachronism', matchedTerm: term };
    }
  }
  if (language === 'ar' && !/[\u0600-\u06FF]/.test(trimmed)) {
    return { valid: false, reason: 'language_mismatch' };
  }
  if (language === 'en' && !/[A-Za-z]/.test(trimmed)) {
    return { valid: false, reason: 'language_mismatch' };
  }
  return { valid: true };
}

export interface RealizeDialogueParams {
  settings: ByokSettings;
  speakerId: string;
  language: Language;
  location: LocationId;
  timeSlot: TimeSlot;
  day: number;
  baseLine: string;
  baseExpression: ExpressionId;
  beliefs: readonly CharacterBelief[];
  mood?: NpcMood;
  socialTier?: SocialTier;
  activeMemoryNote?: string;
  timeoutMs?: number;
}

export type RealizeDialogueResult =
  | {
      ok: true;
      text: string;
      expression: ExpressionId;
      realizedByByok: true;
    }
  | {
      ok: false;
      text: string;
      expression: ExpressionId;
      realizedByByok: false;
      reason:
        | 'disabled'
        | 'network_error'
        | 'http_error'
        | 'schema_invalid'
        | 'era_violation';
    };

export function buildByokPrompt(params: RealizeDialogueParams): {
  system: string;
  user: string;
} {
  const scoped = projectScopedBeliefs(params.speakerId, params.beliefs);
  const beliefSummary =
    scoped.length > 0
      ? scoped
          .map((b) => `- ${b.proposition}=${String(b.value)} (${b.source})`)
          .join('\n')
      : '- No special memories yet.';

  const langRule =
    params.language === 'ar'
      ? 'Respond ONLY in warm, poetic 1940s Egyptian Arabic dialect (عامية مصرية مهذبة من الأربعينات).'
      : 'Respond ONLY in warm, classic 1940s Cairo cinema English.';

  const system = [
    'You are the dialogue phrasing layer for the game "Tram 47" set in 1947 Royal-era Cairo.',
    'STRICT LAWS:',
    '1. Era lock: 1947 Egypt ONLY. Never mention post-1947 inventions, modern slang, TV, internet, phones, or future history.',
    '2. Do NOT invent new plot events, money changes, or facts beyond the approved draft line and scoped character beliefs.',
    `3. ${langRule}`,
    '4. Output STRICT JSON only: {"line": "...", "expression": "smile_warm"|"curious"|"knowing"|"encouraging"}.',
  ].join('\n');

  const contextLines = [
    `Speaker: ${params.speakerId}`,
    `Location: ${params.location} | Time: ${params.timeSlot} | Day: ${params.day}`,
    params.mood ? `Current mood: ${params.mood}` : null,
    params.socialTier ? `Social distance to player: ${params.socialTier}` : null,
    params.activeMemoryNote
      ? `Specific episodic memory: ${params.activeMemoryNote}`
      : null,
    `Scoped beliefs known to ${params.speakerId}:`,
    beliefSummary,
    `Approved canonical line to lightly rephrase in character (keep same meaning & length <= 220 chars):`,
    params.baseLine,
  ].filter((line): line is string => Boolean(line));

  const user = contextLines.join('\n');

  return { system, user };
}

function extractJsonObject(raw: string): unknown {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Governed BYOK LLM realization with strict Zod validation, 1947 era lock,
 * and guaranteed instant fallback to the offline deterministic baseLine.
 */
export async function realizeDialogueWithByok(
  params: RealizeDialogueParams,
  fetchImpl: typeof fetch = fetch
): Promise<RealizeDialogueResult> {
  const fallback = (
    reason: Extract<RealizeDialogueResult, { ok: false }>['reason']
  ): RealizeDialogueResult => ({
    ok: false,
    text: params.baseLine,
    expression: params.baseExpression,
    realizedByByok: false,
    reason,
  });

  if (!params.settings.enabled || !params.settings.apiKey.trim()) {
    return fallback('disabled');
  }

  const { system, user } = buildByokPrompt(params);
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    params.timeoutMs ?? 4500
  );

  try {
    let rawContent = '';

    if (params.settings.provider === 'gemini') {
      const model = params.settings.model.trim() || 'gemini-2.0-flash';
      const base =
        params.settings.endpointUrl.trim() ||
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent`;
      const url = base.includes('key=')
        ? base
        : `${base}${base.includes('?') ? '&' : '?'}key=${encodeURIComponent(
            params.settings.apiKey.trim()
          )}`;

      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: {
            temperature: 0.6,
            maxOutputTokens: 180,
            responseMimeType: 'application/json',
          },
        }),
      });
      if (!res.ok) return fallback('http_error');
      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      rawContent = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    } else {
      const url =
        params.settings.endpointUrl.trim() ||
        'https://api.openai.com/v1/chat/completions';
      const model = params.settings.model.trim() || 'gpt-4o-mini';

      const res = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.settings.apiKey.trim()}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.6,
          max_tokens: 180,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });
      if (!res.ok) return fallback('http_error');
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawContent = data.choices?.[0]?.message?.content ?? '';
    }

    let parsedJson: unknown;
    try {
      parsedJson = extractJsonObject(rawContent);
    } catch {
      return fallback('schema_invalid');
    }

    const validated = ByokResponseSchema.safeParse(parsedJson);
    if (!validated.success) {
      return fallback('schema_invalid');
    }

    const eraCheck = validateEra1947Text(validated.data.line, params.language);
    if (!eraCheck.valid) {
      return fallback('era_violation');
    }

    return {
      ok: true,
      text: validated.data.line.trim(),
      expression: validated.data.expression ?? params.baseExpression,
      realizedByByok: true,
    };
  } catch {
    return fallback('network_error');
  } finally {
    clearTimeout(timeout);
  }
}
