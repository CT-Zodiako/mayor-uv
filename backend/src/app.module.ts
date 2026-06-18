import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { StationsModule } from './modules/stations/stations.module';
import { TelemetryModule } from './modules/telemetry/telemetry.module';
import { AlertsModule } from './modules/alerts/alerts.module';
import { WeatherModule } from './modules/weather/weather.module';
import { FirebaseModule } from './shared/firebase/firebase.module';
import { MqttModule } from './shared/mqtt/mqtt.module';
import { RealtimeModule } from './shared/realtime/realtime.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    FirebaseModule,
    MqttModule,
    RealtimeModule,
    StationsModule,
    TelemetryModule,
    AlertsModule,
    WeatherModule,
  ],
})
export class AppModule {}
