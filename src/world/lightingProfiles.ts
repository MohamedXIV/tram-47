import { Color3, Color4 } from '@babylonjs/core';
import type { TimeSlot } from '../sim/types';

export interface StreetLightingProfile {
  clearColor: Color4;
  fogColor: Color3;
  fogDensity: number;
  hemiIntensity: number;
  hemiDiffuse: Color3;
  hemiGround: Color3;
  dirIntensity: number;
  dirDiffuse: Color3;
  lampIntensity: number;
  doorLampIntensity: number;
  windowEmissive: Color3;
}

export interface ApartmentLightingProfile {
  clearColor: Color4;
  hemiIntensity: number;
  hemiDiffuse: Color3;
  roomLampIntensity: number;
  roomLampDiffuse: Color3;
  windowEmissive: Color3;
}

// Authored in rich full color — monochrome cinema shader converts luminance & contrast cleanly.
export const STREET_LIGHTING: Record<TimeSlot, StreetLightingProfile> = {
  morning: {
    clearColor: new Color4(0.54, 0.52, 0.58, 1),
    fogColor: new Color3(0.62, 0.56, 0.52),
    fogDensity: 0.011,
    hemiIntensity: 0.85,
    hemiDiffuse: new Color3(0.95, 0.84, 0.74),
    hemiGround: new Color3(0.32, 0.27, 0.24),
    dirIntensity: 0.9,
    dirDiffuse: new Color3(1.0, 0.88, 0.7),
    lampIntensity: 0.35,
    doorLampIntensity: 0.55,
    windowEmissive: new Color3(0.45, 0.42, 0.36),
  },
  commute: {
    clearColor: new Color4(0.52, 0.68, 0.84, 1),
    fogColor: new Color3(0.64, 0.73, 0.82),
    fogDensity: 0.008,
    hemiIntensity: 1.0,
    hemiDiffuse: new Color3(0.96, 0.95, 0.92),
    hemiGround: new Color3(0.36, 0.33, 0.29),
    dirIntensity: 1.15,
    dirDiffuse: new Color3(1.0, 0.95, 0.85),
    lampIntensity: 0.05,
    doorLampIntensity: 0.15,
    windowEmissive: new Color3(0.32, 0.36, 0.42),
  },
  work: {
    clearColor: new Color4(0.58, 0.74, 0.88, 1),
    fogColor: new Color3(0.7, 0.76, 0.82),
    fogDensity: 0.006,
    hemiIntensity: 1.12,
    hemiDiffuse: new Color3(1.0, 0.98, 0.94),
    hemiGround: new Color3(0.42, 0.38, 0.32),
    dirIntensity: 1.35,
    dirDiffuse: new Color3(1.0, 0.96, 0.86),
    lampIntensity: 0.0,
    doorLampIntensity: 0.05,
    windowEmissive: new Color3(0.28, 0.32, 0.36),
  },
  evening: {
    clearColor: new Color4(0.32, 0.25, 0.32, 1),
    fogColor: new Color3(0.44, 0.31, 0.28),
    fogDensity: 0.012,
    hemiIntensity: 0.7,
    hemiDiffuse: new Color3(0.94, 0.7, 0.56),
    hemiGround: new Color3(0.24, 0.18, 0.16),
    dirIntensity: 0.78,
    dirDiffuse: new Color3(1.0, 0.68, 0.42),
    lampIntensity: 1.25,
    doorLampIntensity: 1.45,
    windowEmissive: new Color3(0.86, 0.64, 0.32),
  },
  night: {
    clearColor: new Color4(0.06, 0.08, 0.14, 1),
    fogColor: new Color3(0.09, 0.11, 0.17),
    fogDensity: 0.016,
    hemiIntensity: 0.44,
    hemiDiffuse: new Color3(0.62, 0.7, 0.88),
    hemiGround: new Color3(0.14, 0.12, 0.12),
    dirIntensity: 0.42,
    dirDiffuse: new Color3(0.76, 0.82, 0.96),
    lampIntensity: 1.75,
    doorLampIntensity: 1.9,
    windowEmissive: new Color3(0.94, 0.74, 0.38),
  },
};

export const APARTMENT_LIGHTING: Record<TimeSlot, ApartmentLightingProfile> = {
  morning: {
    clearColor: new Color4(0.14, 0.13, 0.14, 1),
    hemiIntensity: 0.88,
    hemiDiffuse: new Color3(1.0, 0.92, 0.8),
    roomLampIntensity: 0.4,
    roomLampDiffuse: new Color3(1.0, 0.88, 0.66),
    windowEmissive: new Color3(0.98, 0.88, 0.72),
  },
  commute: {
    clearColor: new Color4(0.15, 0.16, 0.19, 1),
    hemiIntensity: 0.98,
    hemiDiffuse: new Color3(0.96, 0.96, 0.98),
    roomLampIntensity: 0.2,
    roomLampDiffuse: new Color3(1.0, 0.92, 0.78),
    windowEmissive: new Color3(0.82, 0.9, 1.0),
  },
  work: {
    clearColor: new Color4(0.16, 0.17, 0.2, 1),
    hemiIntensity: 1.08,
    hemiDiffuse: new Color3(1.0, 0.98, 0.94),
    roomLampIntensity: 0.15,
    roomLampDiffuse: new Color3(1.0, 0.94, 0.82),
    windowEmissive: new Color3(0.95, 0.96, 1.0),
  },
  evening: {
    clearColor: new Color4(0.11, 0.09, 0.11, 1),
    hemiIntensity: 0.68,
    hemiDiffuse: new Color3(0.94, 0.74, 0.58),
    roomLampIntensity: 1.45,
    roomLampDiffuse: new Color3(1.0, 0.8, 0.5),
    windowEmissive: new Color3(0.82, 0.56, 0.42),
  },
  night: {
    clearColor: new Color4(0.05, 0.06, 0.09, 1),
    hemiIntensity: 0.45,
    hemiDiffuse: new Color3(0.68, 0.72, 0.84),
    roomLampIntensity: 1.85,
    roomLampDiffuse: new Color3(1.0, 0.86, 0.62),
    windowEmissive: new Color3(0.18, 0.24, 0.38),
  },
};
