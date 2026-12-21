import { describe, expect, it } from 'vitest';
import {
  buildByokPrompt,
  DEFAULT_BYOK_SETTINGS,
  projectScopedBeliefs,
  realizeDialogueWithByok,
  validateEra1947Text,
} from '../../src/narrative/byokRealizer';
import { isWorldInputLocked } from '../../src/sim/interactions';
import type { CharacterBelief } from '../../src/sim/types';

const SAMPLE_BELIEFS: CharacterBelief[] = [
  {
    observerId: 'amm_hassan',
    proposition: 'player_origin',
    value: 'countryside',
    source: 'told',
    confidence: 1,
    observedDay: 1,
  },
  {
    observerId: 'nadia',
    proposition: 'likes_literature',
    value: true,
    source: 'told',
    confidence: 1,
    observedDay: 2,
  },
];

describe('T-14: Governed BYOK LLM Realization Layer', () => {
  it('falls back immediately offline when disabled or missing API key', async () => {
    const res = await realizeDialogueWithByok({
      settings: DEFAULT_BYOK_SETTINGS,
      speakerId: 'amm_hassan',
      language: 'ar',
      location: 'street',
      timeSlot: 'morning',
      day: 1,
      baseLine: 'صباح الفل يا أفندي.',
      baseExpression: 'smile_warm',
      beliefs: SAMPLE_BELIEFS,
    });
    expect(res.ok).toBe(false);
    expect(res.text).toBe('صباح الفل يا أفندي.');
    if (!res.ok) expect(res.reason).toBe('disabled');
  });

  it('scopes character beliefs strictly to the active speaker', () => {
    const hassanBeliefs = projectScopedBeliefs('amm_hassan', SAMPLE_BELIEFS);
    expect(hassanBeliefs).toHaveLength(1);
    expect(hassanBeliefs[0].proposition).toBe('player_origin');

    const prompt = buildByokPrompt({
      settings: { ...DEFAULT_BYOK_SETTINGS, enabled: true, apiKey: 'test-key' },
      speakerId: 'amm_hassan',
      language: 'en',
      location: 'street',
      timeSlot: 'morning',
      day: 1,
      baseLine: 'Good morning, Effendi.',
      baseExpression: 'smile_warm',
      beliefs: SAMPLE_BELIEFS,
    });
    expect(prompt.user).toContain('player_origin=countryside');
    expect(prompt.user).not.toContain('likes_literature');
  });

  it('enforces the 1947 Royal-era anachronism lock in Arabic and English', () => {
    expect(validateEra1947Text('صباح الخير يا أفندي، الترام وصل.', 'ar').valid).toBe(
      true
    );
    const badAr = validateEra1947Text('ابعتلي رسالة على واتساب يا أفندي.', 'ar');
    expect(badAr.valid).toBe(false);
    expect(badAr.reason).toBe('anachronism');

    const badEn = validateEra1947Text('Check the internet for tram times.', 'en');
    expect(badEn.valid).toBe(false);
    expect(badEn.reason).toBe('anachronism');
  });

  it('accepts valid Zod-validated Gemini responses and rejects anachronistic ones', async () => {
    const mockOkFetch = (async () =>
      ({
        ok: true,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      line: 'نهارك أبيض يا أفندي، ترام ٤٧ قرب يوصل المحطة.',
                      expression: 'encouraging',
                    }),
                  },
                ],
              },
            },
          ],
        }),
      }) as Response) as typeof fetch;

    const okRes = await realizeDialogueWithByok(
      {
        settings: {
          enabled: true,
          provider: 'gemini',
          apiKey: 'fake-key',
          model: 'gemini-2.0-flash',
          endpointUrl: '',
        },
        speakerId: 'amm_hassan',
        language: 'ar',
        location: 'street',
        timeSlot: 'morning',
        day: 1,
        baseLine: 'صباح الفل يا أفندي.',
        baseExpression: 'smile_warm',
        beliefs: SAMPLE_BELIEFS,
      },
      mockOkFetch
    );
    expect(okRes.ok).toBe(true);
    expect(okRes.realizedByByok).toBe(true);
    expect(okRes.expression).toBe('encouraging');

    const mockAnachronisticFetch = (async () =>
      ({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  line: 'Just check your smartphone for Tram 47!',
                }),
              },
            },
          ],
        }),
      }) as Response) as typeof fetch;

    const rejected = await realizeDialogueWithByok(
      {
        settings: {
          enabled: true,
          provider: 'openai_compatible',
          apiKey: 'fake-key',
          model: 'gpt-4o-mini',
          endpointUrl: '',
        },
        speakerId: 'amm_hassan',
        language: 'en',
        location: 'street',
        timeSlot: 'morning',
        day: 1,
        baseLine: 'Tram 47 should be arriving shortly.',
        baseExpression: 'smile_warm',
        beliefs: SAMPLE_BELIEFS,
      },
      mockAnachronisticFetch
    );
    expect(rejected.ok).toBe(false);
    expect(rejected.text).toBe('Tram 47 should be arriving shortly.');
    if (!rejected.ok) expect(rejected.reason).toBe('era_violation');
  });

  it('locks world input while Settings modal is open', () => {
    expect(
      isWorldInputLocked({
        activeDialogue: null,
        newspaperOpen: false,
        officeOpen: false,
        shopOpen: false,
        savesOpen: false,
        settingsOpen: true,
      })
    ).toBe(true);
  });
});
