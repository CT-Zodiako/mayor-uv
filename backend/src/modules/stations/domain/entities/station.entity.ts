export interface StationLocation {
  lat: number;
  lng: number;
}

export interface Station {
  id: string;
  name: string;
  enabled: boolean;
  sensorProfile: string;
  location?: StationLocation;
  createdAt?: string;
}
