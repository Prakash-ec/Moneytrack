import type { AuthProviderKind, User } from '@/types/api'
import {
  dummyLoginUser,
  getStoredToken,
  loginUser,
  logoutUser,
  registerUser,
} from './auth'

/**
 * Pluggable authentication provider contract.
 * Active implementation delegates to MoneyTrack's local JWT endpoints.
 * A future FirebaseAuthProviderAdapter can implement this exact interface
 * (exchanging a verified Firebase ID token via backend external identity mapping)
 * without rewriting React pages, components, or ledger ownership.
 */
export interface AuthProviderAdapter {
  readonly kind: AuthProviderKind
  readonly label: string
  signIn: (credentials: { email: string; password: string }) => Promise<User>
  signUp: (payload: {
    email: string
    password: string
    full_name?: string
  }) => Promise<User>
  signInDummy?: (payload?: { full_name?: string }) => Promise<User>
  signOut: () => void
  getAccessToken: () => string | null
}

export const localJwtAuthProvider: AuthProviderAdapter = {
  kind: 'local',
  label: 'Email & password (JWT)',
  signIn: loginUser,
  signUp: registerUser,
  signInDummy: dummyLoginUser,
  signOut: logoutUser,
  getAccessToken: getStoredToken,
}

export function getActiveAuthProvider(): AuthProviderAdapter {
  return localJwtAuthProvider
}
