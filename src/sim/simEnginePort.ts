import {
  computeSimMinutesDelta,
  stepClockMinutes,
  type StepClockMinutesResult,
} from './clock';
import type {
  NpcId,
  NpcLiveRuntimeState,
  TimeScale,
} from './types';

/**
 * Pure, DOM-free, Babylon-free Simulation Engine Port (Worker & WASM Ready).
 *
 * All simulation commands and tick results use plain JSON / StructuredClone-safe
 * payloads. Today this runs synchronously in-thread (`InThreadSimEngine`) for
 * sub-millisecond performance (<0.3ms per tick) and trivial debugging.
 * When Cairo scales to 500+ concurrent agents or deep city-wide economic solvers,
 * swap `createSimEnginePort()` to a `WorkerSimEngine` (or WASM kernel) without
 * touching React UI, Zustand slices, or Babylon.js scenes.
 */

export interface SimTickCommand {
  type: 'tick_clock';
  renderDtSeconds: number;
  timeScale: TimeScale;
  day: number;
  minuteOfDay: number;
  energy: number;
  nextRentDay: number;
  rentOverdue: boolean;
  flags: string[];
  passiveEnergyDrain?: boolean;
}

export interface SimAdvanceMinutesCommand {
  type: 'advance_minutes';
  deltaMinutes: number;
  day: number;
  minuteOfDay: number;
  energy: number;
  nextRentDay: number;
  rentOverdue: boolean;
  flags: string[];
  passiveEnergyDrain?: boolean;
}

export type SimEngineCommand = SimTickCommand | SimAdvanceMinutesCommand;

export interface SimClockTickOutput {
  deltaMinutesApplied: number;
  clock: StepClockMinutesResult;
  npcStates?: Record<NpcId, NpcLiveRuntimeState>;
}

export interface SimEnginePort {
  readonly transport: 'in_thread' | 'web_worker' | 'wasm';
  executeClockTick: (
    command: SimTickCommand | SimAdvanceMinutesCommand,
    npcEvaluator?: (
      day: number,
      minuteOfDay: number,
      deltaMinutes: number
    ) => Record<NpcId, NpcLiveRuntimeState>
  ) => SimClockTickOutput;
}

export function createInThreadSimEnginePort(): SimEnginePort {
  return {
    transport: 'in_thread',
    executeClockTick(command, npcEvaluator) {
      const deltaMinutes =
        command.type === 'tick_clock'
          ? computeSimMinutesDelta(command.renderDtSeconds, command.timeScale)
          : Math.max(0, command.deltaMinutes);

      const clock = stepClockMinutes({
        day: command.day,
        minuteOfDay: command.minuteOfDay,
        deltaMinutes,
        energy: command.energy,
        nextRentDay: command.nextRentDay,
        rentOverdue: command.rentOverdue,
        flags: command.flags,
        passiveEnergyDrain: command.passiveEnergyDrain,
      });

      const npcStates = npcEvaluator
        ? npcEvaluator(clock.day, clock.minuteOfDay, deltaMinutes)
        : undefined;

      return {
        deltaMinutesApplied: deltaMinutes,
        clock,
        npcStates,
      };
    },
  };
}

let activeSimEnginePort: SimEnginePort = createInThreadSimEnginePort();

export function getActiveSimEnginePort(): SimEnginePort {
  return activeSimEnginePort;
}

export function setActiveSimEnginePort(port: SimEnginePort): void {
  activeSimEnginePort = port;
}
