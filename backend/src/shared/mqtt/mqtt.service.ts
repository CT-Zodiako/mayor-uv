import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { connect, IClientOptions, MqttClient } from 'mqtt';

type MessageHandler = (topic: string, payload: Buffer) => void | Promise<void>;

interface Subscription {
  topic: string;
  handler: MessageHandler;
}

@Injectable()
export class MqttService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MqttService.name);
  private readonly subscriptions: Subscription[] = [];
  private client: MqttClient | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    const enabled = this.config.get<string>('MQTT_ENABLED');
    const url = this.config.get<string>('MQTT_URL');

    if (enabled?.toLowerCase() === 'false') {
      this.logger.warn('MQTT is disabled by MQTT_ENABLED=false.');
      return;
    }

    if (!url) {
      this.logger.warn('MQTT is disabled because MQTT_URL is not configured. Set MQTT_URL and MQTT_ENABLED=true to connect.');
      return;
    }

    if (enabled?.toLowerCase() !== 'true') {
      this.logger.warn('MQTT_URL is configured but MQTT_ENABLED is not true. MQTT connection skipped for safety.');
      return;
    }

    const username = this.config.get<string>('MQTT_USERNAME');
    const password = this.config.get<string>('MQTT_PASSWORD');

    const options: IClientOptions = {
      clientId: this.config.get<string>('MQTT_CLIENT_ID') ?? `uv-station-backend-${Math.random().toString(16).slice(2)}`,
      reconnectPeriod: Number(this.config.get<string>('MQTT_RECONNECT_MS') ?? 5000),
      connectTimeout: Number(this.config.get<string>('MQTT_CONNECT_TIMEOUT_MS') ?? 10000),
      clean: true,
    };

    if (username) {
      options.username = username;
      options.password = password;
    }

    this.client = connect(url, options);

    this.client.on('connect', () => {
      this.logger.log(`Connected to MQTT broker ${this.redactBrokerUrl(url)}`);
      this.resubscribeAll();
    });

    this.client.on('message', (topic, payload) => {
      void this.dispatch(topic, payload);
    });

    this.client.on('reconnect', () => this.logger.warn('Reconnecting to MQTT broker...'));
    this.client.on('close', () => this.logger.warn('MQTT connection closed.'));
    this.client.on('error', (error) => this.logger.error(`MQTT error: ${error.message}`));
  }

  onModuleDestroy() {
    this.client?.end(true);
    this.client = null;
  }

  subscribe(topic: string, handler: MessageHandler) {
    this.subscriptions.push({ topic, handler });

    if (!this.client) {
      this.logger.log(`Queued MQTT subscription to ${topic}`);
      return;
    }

    this.subscribeClient(topic);
  }

  private resubscribeAll() {
    for (const { topic } of this.subscriptions) {
      this.subscribeClient(topic);
    }
  }

  private subscribeClient(topic: string) {
    this.client?.subscribe(topic, { qos: 0 }, (error) => {
      if (error) {
        this.logger.error(`Failed to subscribe to MQTT topic ${topic}: ${error.message}`);
        return;
      }

      this.logger.log(`Subscribed to MQTT topic ${topic}`);
    });
  }

  private async dispatch(topic: string, payload: Buffer) {
    const handlers = this.subscriptions.filter((subscription) => this.matches(subscription.topic, topic));

    if (!handlers.length) {
      this.logger.debug(`No handler registered for MQTT topic ${topic}`);
      return;
    }

    for (const subscription of handlers) {
      try {
        await subscription.handler(topic, payload);
      } catch (error) {
        this.logger.error(`MQTT handler failed for ${topic}: ${this.formatError(error)}`);
      }
    }
  }

  private matches(pattern: string, topic: string): boolean {
    const patternParts = pattern.split('/');
    const topicParts = topic.split('/');

    for (let index = 0; index < patternParts.length; index += 1) {
      const patternPart = patternParts[index];
      const topicPart = topicParts[index];

      if (patternPart === '#') {
        return true;
      }

      if (topicPart === undefined) {
        return false;
      }

      if (patternPart !== '+' && patternPart !== topicPart) {
        return false;
      }
    }

    return patternParts.length === topicParts.length;
  }

  private redactBrokerUrl(url: string): string {
    return url.replace(/:\/\/([^:@]+):([^@]+)@/, '://***:***@');
  }

  private formatError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
