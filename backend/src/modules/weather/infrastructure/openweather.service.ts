import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { WeatherData } from '../application/use-cases/get-station-weather.use-case';

interface OpenWeatherResponse {
  weather: Array<{
    main: string;
    description: string;
    icon: string;
  }>;
  main: {
    temp: number;
    humidity: number;
    pressure: number;
  };
  wind: {
    speed: number;
  };
  clouds: {
    all: number;
  };
  visibility: number;
  coord: {
    lat: number;
    lon: number;
  };
  dt: number;
  name?: string;
  sys?: {
    country?: string;
  };
}

interface CacheEntry {
  data: WeatherData;
  expiresAt: number;
}

@Injectable()
export class OpenWeatherService {
  private readonly logger = new Logger(OpenWeatherService.name);
  private readonly apiKey: string;
  private readonly baseUrl = 'https://api.openweathermap.org/data/2.5/weather';
  private readonly cacheTtlMs: number;
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {
    this.apiKey = this.config.get<string>('OPENWEATHER_API_KEY') ?? '';
    const minutes = Number(this.config.get<string>('OPENWEATHER_CACHE_TTL_MINUTES') ?? 10);
    this.cacheTtlMs = Number.isFinite(minutes) && minutes > 0 ? minutes * 60 * 1000 : 10 * 60 * 1000;
  }

  async getCurrentWeather(lat: number, lng: number): Promise<WeatherData> {
    if (!this.apiKey) {
      throw new Error('OPENWEATHER_API_KEY is not configured');
    }

    const cacheKey = `${lat.toFixed(4)},${lng.toFixed(4)}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      this.logger.debug(`Returning cached weather for ${cacheKey}`);
      return cached.data;
    }

    const params = {
      lat: String(lat),
      lon: String(lng),
      appid: this.apiKey,
      units: 'metric',
      lang: 'es',
    };

    try {
      const { data } = await firstValueFrom(
        this.http.get<OpenWeatherResponse>(this.baseUrl, { params }),
      );

      const weather = data.weather[0] ?? { main: 'Unknown', description: 'No disponible', icon: '01d' };

      const result: WeatherData = {
        summary: this.translateSummary(weather.main),
        description: this.capitalize(weather.description),
        iconUrl: `https://openweathermap.org/img/wn/${weather.icon}@2x.png`,
        cloudiness: data.clouds?.all ?? 0,
        temperature: data.main?.temp ?? 0,
        humidity: data.main?.humidity ?? 0,
        pressure: data.main?.pressure ?? 0,
        windSpeed: data.wind?.speed ?? 0,
        visibility: data.visibility ?? 0,
        location: { lat: data.coord.lat, lng: data.coord.lon },
        city: data.name ?? null,
        country: data.sys?.country ?? null,
        updatedAt: new Date((data.dt ?? Date.now() / 1000) * 1000).toISOString(),
      };

      this.cache.set(cacheKey, { data: result, expiresAt: Date.now() + this.cacheTtlMs });
      return result;
    } catch (error) {
      this.logger.error(`OpenWeather request failed: ${this.formatError(error)}`);
      throw error;
    }
  }

  private translateSummary(main: string): string {
    const map: Record<string, string> = {
      Clear: 'Despejado',
      Clouds: 'Nublado',
      Rain: 'Lluvia',
      Drizzle: 'Llovizna',
      Thunderstorm: 'Tormenta',
      Snow: 'Nieve',
      Mist: 'Neblina',
      Fog: 'Niebla',
      Haze: 'Bruma',
      Dust: 'Polvo',
      Smoke: 'Humo',
    };
    return map[main] ?? main;
  }

  private capitalize(text: string): string {
    return text.replace(/\b\w/g, (char) => char.toUpperCase());
  }

  private formatError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
