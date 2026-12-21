import type {
  DossierDecision,
  JobDefinition,
  OfficeBanterChoice,
  OfficeDossier,
  OfficeInterruption,
  OfficeShiftSummary,
} from './types';

export const BONUS_PER_CORRECT_PIASTERS = 8;

export function selectShiftDossiers(
  allDossiers: readonly OfficeDossier[],
  jobId: string,
  day: number
): OfficeDossier[] {
  const jobDossiers = allDossiers.filter((d) => d.jobId === jobId);
  if (jobDossiers.length <= 1) return [...jobDossiers];

  // Deterministic rotation by day so repeat shifts open with a fresh top sheet.
  const offset = Math.max(0, day - 1) % jobDossiers.length;
  return [...jobDossiers.slice(offset), ...jobDossiers.slice(0, offset)];
}

export function selectShiftInterruption(
  interruptions: readonly OfficeInterruption[],
  day: number
): OfficeInterruption | null {
  if (interruptions.length === 0) return null;
  const idx = Math.max(0, day - 1) % interruptions.length;
  return interruptions[idx];
}

export function evaluateDossierDecision(
  dossier: OfficeDossier,
  decision: DossierDecision
): boolean {
  return dossier.correctAction === decision;
}

export function computeShiftSummary(params: {
  job: JobDefinition;
  correctCount: number;
  totalDossiers: number;
  banterChoice: OfficeBanterChoice | null;
}): OfficeShiftSummary {
  const accuracyBonusPiasters =
    Math.max(0, params.correctCount) * BONUS_PER_CORRECT_PIASTERS;
  const banterBonusPiasters = params.banterChoice?.bonusPiasters ?? 0;
  const totalEarnedPiasters =
    params.job.dailyWagePiasters + accuracyBonusPiasters + banterBonusPiasters;
  const banterEnergy = params.banterChoice?.energyDelta ?? 0;
  const energyDelta = -params.job.energyCost + banterEnergy;

  return {
    jobId: params.job.id,
    totalDossiers: params.totalDossiers,
    correctCount: params.correctCount,
    baseWagePiasters: params.job.dailyWagePiasters,
    accuracyBonusPiasters,
    banterBonusPiasters,
    totalEarnedPiasters,
    energyDelta,
  };
}
