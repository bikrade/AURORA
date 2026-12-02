export interface AuthDriver {
  initialize(): Promise<boolean>
  signIn(): Promise<void>
  getToken(): Promise<string>
  signOut(): Promise<void>
}
