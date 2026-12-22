import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  fetchAuthStatus,
  loginUser,
  logoutUser,
  setupInitialAdmin,
  type AuthUser,
} from '../api.js';

export type AuthStateStatus = 'loading' | 'setup' | 'unauthenticated' | 'authenticated';

interface AuthContextValue {
  status: AuthStateStatus;
  user: AuthUser | null;
  hasExistingProjects: boolean;
  refreshAuth: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<void>;
  setupAdmin: (input: {
    username: string;
    email: string;
    displayName?: string;
    password: string;
  }) => Promise<{ migratedProjects: number }>;
  logout: () => Promise<void>;
  setUser: (user: AuthUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStateStatus>('loading');
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [hasExistingProjects, setHasExistingProjects] = useState(false);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetchAuthStatus();
      setHasExistingProjects(res.hasExistingProjects);
      if (res.authenticated && res.user) {
        setUserState(res.user);
        setStatus('authenticated');
      } else if (res.needsSetup) {
        setUserState(null);
        setStatus('setup');
      } else {
        setUserState(null);
        setStatus('unauthenticated');
      }
    } catch {
      setUserState(null);
      setStatus('unauthenticated');
    }
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  const login = useCallback(async (identifier: string, password: string) => {
    const res = await loginUser(identifier, password);
    setUserState(res.user);
    setStatus('authenticated');
  }, []);

  const setupAdmin = useCallback(
    async (input: {
      username: string;
      email: string;
      displayName?: string;
      password: string;
    }) => {
      const res = await setupInitialAdmin(input);
      setUserState(res.user);
      setStatus('authenticated');
      return { migratedProjects: res.migratedProjects };
    },
    [],
  );

  const logout = useCallback(async () => {
    await logoutUser();
    setUserState(null);
    setStatus('unauthenticated');
  }, []);

  const setUser = useCallback((nextUser: AuthUser) => {
    setUserState(nextUser);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        status,
        user,
        hasExistingProjects,
        refreshAuth,
        login,
        setupAdmin,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}

