export interface Station {
  id: string;
  name: string;
  enabled: boolean;
  sensorProfile: string;
  location?: {
    lat: number;
    lng: number;
  };
}
