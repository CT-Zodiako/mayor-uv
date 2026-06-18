export type UvRiskLevel = 'low' | 'moderate' | 'high' | 'very_high' | 'extreme';

export function classifyUvRisk(uvIndex: number): UvRiskLevel {
  if (uvIndex >= 11) return 'extreme';
  if (uvIndex >= 8) return 'very_high';
  if (uvIndex >= 6) return 'high';
  if (uvIndex >= 3) return 'moderate';
  return 'low';
}
