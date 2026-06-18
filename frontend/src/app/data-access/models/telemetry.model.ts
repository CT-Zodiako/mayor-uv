export interface SensorValue {
  type: string;
  label?: string;
  value: number;
  unit: string;
}

export interface TelemetryReading {
  stationId: string;
  timestamp?: string;
  location?: {
    lat: number;
    lng: number;
  };
  sensors: SensorValue[];
  riskLevel?: 'low' | 'moderate' | 'high' | 'very_high' | 'extreme';
}
