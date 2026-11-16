export interface LoginUserDto {
  email: string;
  password: string;
}
export interface RegisterUserDto extends LoginUserDto {
  firstName: string;
  lastName: string;
}
export interface RegisteredUserDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}
export interface SessionData {
  token: string;
  email: string;
  expiresAt: number;
}
