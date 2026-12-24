import { IsEmail, IsString, Length, MaxLength } from 'class-validator';

export class RegisterDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @Length(8, 72)
  password!: string;
}

export class LoginDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @Length(8, 72)
  password!: string;
}

export class RefreshDto {
  @IsString()
  @Length(20, 4096)
  refreshToken!: string;
}

export class EmailDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class VerifyEmailDto {
  @IsString()
  @Length(20, 256)
  token!: string;
}

export class ResetPasswordDto {
  @IsString()
  @Length(20, 256)
  token!: string;

  @IsString()
  @Length(8, 72)
  newPassword!: string;
}
