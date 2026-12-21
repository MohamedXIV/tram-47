export type Language = 'ar' | 'en';
export type VisualMode = 'monochrome' | 'color';
export type LocationId = 'street' | 'apartment';
export type TimeSlot = 'morning' | 'afternoon' | 'evening';

export type ExpressionId = 'smile_warm' | 'curious' | 'knowing' | 'encouraging';

export interface FurnitureItem {
  id: 'radio_table' | 'armchair' | 'rug';
  x: number;
  z: number;
}

export interface ActiveDialogue {
  lineId: string;
  speakerId: string;
  expression: ExpressionId;
  text: {
    ar: string;
    en: string;
  };
}
