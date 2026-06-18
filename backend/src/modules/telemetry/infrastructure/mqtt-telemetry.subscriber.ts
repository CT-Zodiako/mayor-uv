import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MqttService } from '../../../shared/mqtt/mqtt.service';
import { SaveTelemetryUseCase } from '../application/use-cases/save-telemetry.use-case';
import { CreateTelemetryDto } from '../dto/create-telemetry.dto';

@Injectable()
export class MqttTelemetrySubscriber implements OnModuleInit {
  private readonly logger = new Logger(MqttTelemetrySubscriber.name);

  constructor(
    private readonly mqtt: MqttService,
    private readonly saveTelemetry: SaveTelemetryUseCase,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    const telemetryTopic = this.config.get<string>('MQTT_TELEMETRY_TOPIC') ?? 'uv-station/+/telemetry';
    const statusTopic = this.config.get<string>('MQTT_STATUS_TOPIC') ?? 'uv-station/+/status';

    this.mqtt.subscribe(telemetryTopic, async (topic, payload) => {
      const dto = await this.parseTelemetryPayload(topic, payload);
      if (!dto) {
        return;
      }

      const saved = await this.saveTelemetry.execute(dto);
      this.logger.debug(`Saved MQTT telemetry for ${saved.stationId}`);
    });

    this.mqtt.subscribe(statusTopic, (topic, payload) => {
      this.logStatusPayload(topic, payload);
    });
  }

  private async parseTelemetryPayload(topic: string, payload: Buffer): Promise<CreateTelemetryDto | null> {
    try {
      const parsed = JSON.parse(payload.toString()) as unknown;
      const dto = plainToInstance(CreateTelemetryDto, parsed);
      const errors = await validate(dto, { whitelist: true });

      if (errors.length) {
        this.logger.warn(`Invalid MQTT telemetry on ${topic}: ${errors.map((error) => error.property).join(', ')}`);
        return null;
      }

      const stationIdFromTopic = this.stationIdFromTopic(topic);
      if (stationIdFromTopic && dto.stationId !== stationIdFromTopic) {
        this.logger.warn(`MQTT stationId mismatch on ${topic}. Payload=${dto.stationId}, topic=${stationIdFromTopic}. Using payload stationId.`);
      }

      return dto;
    } catch (error) {
      this.logger.warn(`Invalid MQTT telemetry payload on ${topic}: ${this.formatError(error)}`);
      return null;
    }
  }

  private logStatusPayload(topic: string, payload: Buffer) {
    try {
      const status = JSON.parse(payload.toString()) as Record<string, unknown>;
      const stationId = this.stationIdFromTopic(topic) ?? String(status.stationId ?? 'unknown');
      this.logger.log(`MQTT status for ${stationId}: ${JSON.stringify(status)}`);
    } catch {
      this.logger.warn(`Invalid MQTT status payload on ${topic}`);
    }
  }

  private stationIdFromTopic(topic: string): string | null {
    const [, stationId] = topic.split('/');
    return stationId || null;
  }

  private formatError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
