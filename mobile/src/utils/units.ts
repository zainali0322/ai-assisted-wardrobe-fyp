export type LengthUnit = 'cm' | 'in' | 'ft_in';

export function cmToInches(cm: number): number {
  return Number((cm / 2.54).toFixed(1));
}

export function inchesToCm(inches: number): number {
  return Number((inches * 2.54).toFixed(1));
}

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const totalInches = cm / 2.54;
  const feet = Math.floor(totalInches / 12);
  const inches = Number((totalInches - feet * 12).toFixed(1));
  return { feet, inches };
}

export function feetInchesToCm(feet: number, inches: number): number {
  const totalInches = (feet || 0) * 12 + (inches || 0);
  return Number((totalInches * 2.54).toFixed(1));
}

export function formatLength(cm: number | null | undefined, unit: LengthUnit): string {
  if (cm == null || Number.isNaN(cm)) return '—';
  if (unit === 'cm') return `${Number(cm.toFixed(1))} cm`;
  if (unit === 'in') return `${cmToInches(cm)} in`;
  const { feet, inches } = cmToFeetInches(cm);
  return `${feet}' ${inches}"`;
}

export function convertFromCm(cm: number | null | undefined, unit: LengthUnit): string {
  if (cm == null || Number.isNaN(cm)) return '';
  if (unit === 'cm') return String(Number(cm.toFixed(1)));
  if (unit === 'in') return String(cmToInches(cm));
  const { feet, inches } = cmToFeetInches(cm);
  return `${feet}ft ${inches}in`;
}