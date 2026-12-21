import { Compiler } from 'inkjs/full';
import type {
  BeliefSource,
  ExpressionId,
  NarrativeEffect,
} from '../sim/types';

export interface InkChoiceItem {
  index: number;
  text: string;
}

export interface InkStepResult {
  speakerId: string;
  expression: ExpressionId;
  text: string;
  choices: InkChoiceItem[];
  effects: NarrativeEffect[];
  canContinue: boolean;
  done: boolean;
}

const VALID_EXPRESSIONS = new Set<ExpressionId>([
  'smile_warm',
  'curious',
  'knowing',
  'encouraging',
]);

const VALID_SOURCES = new Set<BeliefSource>([
  'witnessed',
  'told',
  'newspaper',
  'rumor',
]);

function parseScalarValue(raw: string): string | boolean | number {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  const num = Number(raw);
  if (!Number.isNaN(num) && raw.trim() !== '') return num;
  return raw;
}

/**
 * Parses structured `# effect:...` tags emitted by authored `.ink` scripts
 * into typed simulation NarrativeEffects (never mutating state directly).
 */
export function parseInkTags(
  tags: readonly string[],
  fallbackSpeaker: string,
  fallbackExpression: ExpressionId
): {
  speakerId: string;
  expression: ExpressionId;
  effects: NarrativeEffect[];
} {
  let speakerId = fallbackSpeaker;
  let expression = fallbackExpression;
  const effects: NarrativeEffect[] = [];

  for (const rawTag of tags) {
    const tag = rawTag.trim();
    if (tag.startsWith('speaker:')) {
      const value = tag.slice('speaker:'.length).trim();
      if (value) speakerId = value;
      continue;
    }

    if (tag.startsWith('expression:')) {
      const value = tag.slice('expression:'.length).trim() as ExpressionId;
      if (VALID_EXPRESSIONS.has(value)) {
        expression = value;
      }
      continue;
    }

    if (tag.startsWith('effect:add_flag:')) {
      const flag = tag.slice('effect:add_flag:'.length).trim();
      if (flag) {
        effects.push({ type: 'add_flag', flag });
      }
      continue;
    }

    if (tag.startsWith('effect:belief:')) {
      // Format: effect:belief:<observerId>:<proposition>:<value>:<source>
      const parts = tag.slice('effect:belief:'.length).split(':');
      if (parts.length >= 4) {
        const [observerId, proposition, rawVal, rawSource] = parts;
        const source = VALID_SOURCES.has(rawSource as BeliefSource)
          ? (rawSource as BeliefSource)
          : 'told';
        if (observerId && proposition) {
          effects.push({
            type: 'record_belief',
            observerId: observerId.trim(),
            proposition: proposition.trim(),
            value: parseScalarValue(rawVal.trim()),
            source,
          });
        }
      }
      continue;
    }

    if (tag.startsWith('effect:rel:')) {
      // Format: effect:rel:<fromId>:<toId>:<metric>:<delta>[:<metric>:<delta>...]
      const parts = tag.slice('effect:rel:'.length).split(':');
      if (parts.length >= 4) {
        const fromId = parts[0].trim();
        const toId = parts[1].trim();
        const relEffect: Extract<NarrativeEffect, { type: 'adjust_relationship' }> = {
          type: 'adjust_relationship',
          fromId,
          toId,
        };
        for (let i = 2; i + 1 < parts.length; i += 2) {
          const metric = parts[i].trim();
          const delta = Number.parseInt(parts[i + 1].trim(), 10);
          if (Number.isNaN(delta)) continue;
          if (metric === 'familiarity') relEffect.familiarityDelta = delta;
          if (metric === 'affection') relEffect.affectionDelta = delta;
          if (metric === 'trust') relEffect.trustDelta = delta;
          if (metric === 'respect') relEffect.respectDelta = delta;
        }
        effects.push(relEffect);
      }
      continue;
    }
  }

  return { speakerId, expression, effects };
}

export class InkSceneRunner {
  private story: NonNullable<ReturnType<Compiler['Compile']>>;
  private speakerId: string;
  private expression: ExpressionId;

  constructor(
    inkSource: string,
    defaultSpeakerId: string,
    defaultExpression: ExpressionId = 'smile_warm'
  ) {
    const compiled = new Compiler(inkSource).Compile();
    if (!compiled) {
      throw new Error('Failed to compile Ink scene source.');
    }
    this.story = compiled;
    this.speakerId = defaultSpeakerId;
    this.expression = defaultExpression;
  }

  public step(): InkStepResult {
    const lines: string[] = [];
    const collectedEffects: NarrativeEffect[] = [];

    if (this.story.canContinue) {
      const nextLine = this.story.Continue();
      const trimmed = nextLine ? nextLine.trim() : '';
      if (trimmed) {
        lines.push(trimmed);
      }
      const tags = this.story.currentTags ?? [];
      const parsed = parseInkTags(tags, this.speakerId, this.expression);
      this.speakerId = parsed.speakerId;
      this.expression = parsed.expression;
      collectedEffects.push(...parsed.effects);
    }

    const choices: InkChoiceItem[] = this.story.currentChoices.map((choice) => ({
      index: choice.index,
      text: choice.text.trim(),
    }));

    const done = !this.story.canContinue && choices.length === 0;

    return {
      speakerId: this.speakerId,
      expression: this.expression,
      text: lines.join('\n'),
      choices,
      effects: collectedEffects,
      canContinue: this.story.canContinue,
      done,
    };
  }

  public choose(choiceIndex: number): InkStepResult {
    this.story.ChooseChoiceIndex(choiceIndex);
    return this.step();
  }
}
