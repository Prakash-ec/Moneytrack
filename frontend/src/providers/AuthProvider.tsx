import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import type { AuthProviderKind, SetupStatus, User } from '@/types/api'
import {
  fetchCurrentUser,
  fetchSetupStatus,
  getStoredToken,
  getStoredUser,
} from '@/services/auth'
import { getActiveAuthProvider } from '@/services/authProvider'
import { ApiError } from '@/services/api'
import { clearApiCache } from '@/hooks/useApiQuery'
import { resetWalletBalanceBaseline } from '@/utils/walletEvents'

interface AuthContextValue {
  user: User | null
  token: string | null
  authProvider: AuthProviderKind
  isAuthenticated: boolean
  isLoading: boolean
  isValidatingSession: boolean
  setupStatus: SetupStatus | null
  login: (credentials: { email: string; password: string }) => Promise<void>
  register: (payload: { email: string; password: string; full_name?: string }) => Promise<void>
  dummyLogin: (payload?: { full_name?: string }) => Promise<void>
  logout: () => void
  refreshSetupStatus: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const providerAdapter = getActiveAuthProvider()
  const [token, setToken] = useState<string | null>(() => getStoredToken())
  const [user, setUser] = useState<User | null>(() => getStoredUser())
  const [setupStatus, setSetupStatus] = useState<SetupStatus | null>(null)
  // Render app shell immediately when a cached token + user already exist locally
  const [isLoading, setIsLoading] = useState<boolean>(
    () => Boolean(getStoredToken() && !getStoredUser()),
  )
  const [isValidatingSession, setIsValidatingSession] = useState<boolean>(false)

  const refreshSetupStatus = useCallback(async () => {
    try {
      const status = await fetchSetupStatus()
      setSetupStatus(status)
    } catch {
      setSetupStatus({
        is_configured: true,
        user_count: 1,
        allow_registration: false,
        allow_dummy_login: false,
        backend_unavailable: true,
      })
    }
  }, [])

  useEffect(() => {
    let isMounted = true

    async function initialize() {
      const currentToken = getStoredToken()
      const cachedUser = getStoredUser()

      if (currentToken && cachedUser) {
        setIsLoading(false)
        setIsValidatingSession(true)
      } else {
        setIsLoading(Boolean(currentToken) || false)
      }

      try {
        const [, userResult] = await Promise.allSettled([
          refreshSetupStatus(),
          currentToken ? fetchCurrentUser() : Promise.resolve(null),
        ])

        if (!isMounted) return

        if (!currentToken) {
          setUser(null)
          setToken(null)
        } else if (userResult.status === 'fulfilled' && userResult.value) {
          setUser(userResult.value)
          setToken(currentToken)
        } else if (userResult.status === 'rejected') {
          const err = userResult.reason
          if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
            providerAdapter.signOut()
            setUser(null)
            setToken(null)
          } else {
            // Preserve offline / sleeping-DB session gracefully
            setToken(currentToken)
          }
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
          setIsValidatingSession(false)
        }
      }
    }

    void initialize()

    const handleUnauthorized = () => {
      clearApiCache()
      resetWalletBalanceBaseline()
      setUser(null)
      setToken(null)
    }

    const handleAuthChanged = () => {
      setToken(getStoredToken())
      setUser(getStoredUser())
    }

    window.addEventListener('moneytrack:unauthorized', handleUnauthorized)
    window.addEventListener('moneytrack:auth-changed', handleAuthChanged)

    return () => {
      isMounted = false
      window.removeEventListener('moneytrack:unauthorized', handleUnauthorized)
      window.removeEventListener('moneytrack:auth-changed', handleAuthChanged)
    }
  }, [providerAdapter, refreshSetupStatus])

  const login = useCallback(
    async (credentials: { email: string; password: string }) => {
      clearApiCache()
      const authenticatedUser = await providerAdapter.signIn(credentials)
      setToken(providerAdapter.getAccessToken())
      setUser(authenticatedUser)
    },
    [providerAdapter],
  )

  const register = useCallback(
    async (payload: { email: string; password: string; full_name?: string }) => {
      clearApiCache()
      const registeredUser = await providerAdapter.signUp(payload)
      setToken(providerAdapter.getAccessToken())
      setUser(registeredUser)
    },
    [providerAdapter],
  )

  const dummyLogin = useCallback(
    async (payload?: { full_name?: string }) => {
      if (!providerAdapter.signInDummy) {
        throw new Error('Dummy login is not supported by the active authentication provider.')
      }
      clearApiCache()
      const demoUser = await providerAdapter.signInDummy(payload)
      setToken(providerAdapter.getAccessToken())
      setUser(demoUser)
    },
    [providerAdapter],
  )

  const logout = useCallback(() => {
    clearApiCache()
    resetWalletBalanceBaseline()
    providerAdapter.signOut()
    setUser(null)
    setToken(null)
  }, [providerAdapter])

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        authProvider: providerAdapter.kind,
        isAuthenticated: Boolean(token),
        isLoading,
        isValidatingSession,
        setupStatus,
        login,
        register,
        dummyLogin,
        logout,
        refreshSetupStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}
