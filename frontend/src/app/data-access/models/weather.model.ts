export interface WeatherData {
  summary: string;
  description: string;
  iconUrl?: string;
  cloudiness: number;
  temperature: number;
  humidity: number;
  pressure: number;
  windSpeed: number;
  visibility: number;
  location: { lat: number; lng: number };
  city: string | null;
  country: string | null;
  updatedAt: string;
}
