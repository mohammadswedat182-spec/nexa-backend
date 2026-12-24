import { IsObject, IsString, Matches, MaxLength } from 'class-validator';

export class WriteDocumentDto {
  @IsObject()
  data!: Record<string, unknown>;
}

export class CollectionParamDto {
  @IsString()
  @MaxLength(64)
  @Matches(/^[a-zA-Z][a-zA-Z0-9_-]*$/)
  collection!: string;
}
