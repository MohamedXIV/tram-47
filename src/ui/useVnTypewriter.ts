import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const SOFT_PAUSE_PUNCTUATION = new Set(['،', ',', '؛', ';', ':']);
const BEAT_PAUSE_PUNCTUATION = new Set(['.', '؟', '?', '!', '…', '—', '–']);

/**
 * Splits a string into visual grapheme clusters so Arabic letters stay bound
 * to their diacritics (tashkeel) and surrogate pairs never split mid-glyph.
 */
export function segmentGraphemes(text: string): string[] {
  if (!text) return [];

  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const SegmenterCtor = (
      Intl as unknown as {
        Segmenter: new (
          locales?: string,
          options?: { granularity: 'grapheme' }
        ) => { segment(input: string): Iterable<{ segment: string }> };
      }
    ).Segmenter;
    const segmenter = new SegmenterCtor(undefined, { granularity: 'grapheme' });
    const out: string[] = [];
    for (const part of segmenter.segment(text)) {
      out.push(part.segment);
    }
    return out;
  }

  const matches = text.match(
    /(?:[\uD800-\uDBFF][\uDC00-\uDFFF]|[^\u064B-\u065F\u0670\u0300-\u036F])[\u064B-\u065F\u0670\u0300-\u036F]*/g
  );
  return matches ? [...matches] : Array.from(text);
}

/**
 * Returns the visual-novel reveal cadence (in ms) after emitting a grapheme.
 * Gives natural breathing pauses at Arabic/English commas, colons, and sentence stops.
 */
export function getGraphemeDelayMs(grapheme: string): number {
  if (!grapheme) return 28;
  const trimmed = grapheme.trim();
  if (!trimmed) return 14;
  if (BEAT_PAUSE_PUNCTUATION.has(trimmed)) return 210;
  if (SOFT_PAUSE_PUNCTUATION.has(trimmed)) return 125;
  return 28;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface VnTypewriterState {
  visibleText: string;
  isComplete: boolean;
  skipToEnd: () => void;
}

/**
 * Smooth Visual Novel character-by-character text reveal hook.
 * Always outputs a single contiguous string so Arabic RTL cursive shaping
 * and ligatures remain 100% intact with zero per-letter <span> fragmentation.
 */
export function useVnTypewriter(
  fullText: string,
  resetKey: string
): VnTypewriterState {
  const graphemes = useMemo(() => segmentGraphemes(fullText), [fullText]);
  const totalCount = graphemes.length;
  const reducedMotion = prefersReducedMotion();

  const [revealedCount, setRevealedCount] = useState<number>(() =>
    reducedMotion || totalCount === 0 ? totalCount : 0
  );

  const rafIdRef = useRef<number | null>(null);
  const countRef = useRef<number>(revealedCount);
  countRef.current = revealedCount;

  const cancelAnimation = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const skipToEnd = useCallback(() => {
    cancelAnimation();
    countRef.current = totalCount;
    setRevealedCount(totalCount);
  }, [cancelAnimation, totalCount]);

  useEffect(() => {
    cancelAnimation();

    if (reducedMotion || totalCount === 0) {
      countRef.current = totalCount;
      setRevealedCount(totalCount);
      return;
    }

    countRef.current = 0;
    setRevealedCount(0);

    let lastTimestamp: number | null = null;
    let accumulator = 0;

    const step = (timestamp: number) => {
      if (lastTimestamp === null) {
        lastTimestamp = timestamp;
      }
      const delta = Math.min(timestamp - lastTimestamp, 120);
      lastTimestamp = timestamp;
      accumulator += delta;

      let nextCount = countRef.current;
      while (nextCount < totalCount) {
        const currentDelay =
          nextCount === 0 ? 18 : getGraphemeDelayMs(graphemes[nextCount - 1]);
        if (accumulator < currentDelay) break;
        accumulator -= currentDelay;
        nextCount += 1;
      }

      if (nextCount !== countRef.current) {
        countRef.current = nextCount;
        setRevealedCount(nextCount);
      }

      if (nextCount < totalCount) {
        rafIdRef.current = requestAnimationFrame(step);
      } else {
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = requestAnimationFrame(step);
    return cancelAnimation;
  }, [resetKey, totalCount, reducedMotion, graphemes, cancelAnimation]);

  const isComplete = revealedCount >= totalCount;
  const visibleText = useMemo(
    () => (isComplete ? fullText : graphemes.slice(0, revealedCount).join('')),
    [isComplete, fullText, graphemes, revealedCount]
  );

  return {
    visibleText,
    isComplete,
    skipToEnd,
  };
}
