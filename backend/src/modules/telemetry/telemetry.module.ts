import { Module } from '@nestjs/common';
import { RealtimeModule } from '../../shared/realtime/realtime.module';
import { MqttModule } from '../../shared/mqtt/mqtt.module';
import { StationsModule } from '../stations/stations.module';
import { GetHistoryRangeUseCase } from './application/use-cases/get-history-range.use-case';
import { GetHistoryUseCase } from './application/use-cases/get-history.use-case';
import { GetLatestReadingUseCase } from './application/use-cases/get-latest-reading.use-case';
import { SaveTelemetryUseCase } from './application/use-cases/save-telemetry.use-case';
import { TELEMETRY_REPOSITORY } from './domain/repositories/telemetry.repository';
import { FirebaseTelemetryRepository } from './infrastructure/firebase-telemetry.repository';
import { MqttTelemetrySubscriber } from './infrastructure/mqtt-telemetry.subscriber';
import { TelemetryController } from './presentation/telemetry.controller';

@Module({
  imports: [RealtimeModule, MqttModule, StationsModule],
  controllers: [TelemetryController],
  providers: [
    SaveTelemetryUseCase,
    GetLatestReadingUseCase,
    GetHistoryUseCase,
    GetHistoryRangeUseCase,
    MqttTelemetrySubscriber,
    { provide: TELEMETRY_REPOSITORY, useClass: FirebaseTelemetryRepository },
  ],
  exports: [TELEMETRY_REPOSITORY],
})
export class TelemetryModule {}
