import { IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';

export class CreateProjectDto {
  @IsString()
  @Length(2, 80)
  name!: string;

  @IsString()
  @Length(2, 48)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class UpdateProjectDto {
  @IsOptional()
  @IsString()
  @Length(2, 80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class UpdateProjectLimitsDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000000)
  maxDocuments?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  maxStorageBytes?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100000)
  maxStorageFiles?: number;
}
