import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';

class LocationDto {
  @IsNumber()
  lat!: number;

  @IsNumber()
  lng!: number;
}

class SensorValueDto {
  @IsString()
  type!: string;

  @IsOptional()
  @IsString()
  label?: string;

  @IsNumber()
  value!: number;

  @IsString()
  unit!: string;
}

export class CreateTelemetryDto {
  @IsString()
  stationId!: string;

  @IsOptional()
  @IsString()
  timestamp?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => LocationDto)
  location?: LocationDto;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => SensorValueDto)
  sensors!: SensorValueDto[];
}
