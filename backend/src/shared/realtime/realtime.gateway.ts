import { Logger } from '@nestjs/common';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';
import { TelemetryReading } from '../../modules/telemetry/domain/entities/sensor-reading.entity';

@WebSocketGateway({ cors: { origin: true } })
export class RealtimeGateway {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server?: Server;

  emitTelemetry(stationId: string, reading: TelemetryReading) {
    this.logger.debug(`Emitting telemetry for ${stationId}`);
    this.server?.emit(`stations/${stationId}/telemetry`, reading);
  }
}
