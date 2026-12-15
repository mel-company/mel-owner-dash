import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { systemAuthService } from '../services/systemAuthService';
import { hasFullAccess, roleDefaults, type PageKey } from '@/lib/permissions';

export type UserRole = 'owner' | 'admin' | 'employee' | 'support' | 'developer' | 'accountant';

export interface User {
  id: string;
  username: string;
  role: UserRole;
  name: string;
  email?: string;
  /** `preset:N` or an uploaded photo's url; unset means the default avatar. */
  avatar?: string | null;
  /** Pages this member opens, from the server; until it answers, the role's defaults. */
  permissions?: PageKey[];
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<User | null>;
  /** Signs in with tokens the API already issued (the invite page). */
  signInWithTokens: (token: string, refreshToken?: string) => User | null;
  logout: () => Promise<void>;
  hasAccess: (requiredRole: UserRole[]) => boolean;
  /** Can the signed-in member open this page? */
  can: (page: PageKey) => boolean;
  /**
   * False until the server said which pages this member opens. Until then
   * `can` only knows the role's defaults, so a member given extra pages was
   * sent away from them (and landed on the wrong first page).
   */
  permissionsReady: boolean;
  setAvatar: (avatar: string | null) => void;
}

const roleMap: Record<string, UserRole> = {
  DEVELOPER: 'developer',
  OWNER: 'owner',
  ADMIN: 'admin',
  EMPLOYEE: 'employee',
  SUPPORT: 'support',
  ACCOUNTANT: 'accountant',
};

/**
 * A JWT's payload. It is base64url, and the JSON inside is UTF-8: `atob` alone
 * hands back one character per byte, which turned Arabic names into
 * "Ø­Ø³Ù†"-style mojibake.
 */
const decodeJwtPayload = (token: string): Record<string, unknown> => {
  const part = token.split('.')[1];
  if (!part) throw new Error('Malformed token');
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
};

/** The signed-in member from their token, or null if it can't be read. */
const userFromToken = (token: string): User | null => {
  try {
    const payload = decodeJwtPayload(token) as { id: string; email?: string; name?: string; role?: string };
    const role = roleMap[String(payload.role || '').toUpperCase()];
    if (!role) {
      console.error('Unknown user role:', payload.role);
      return null;
    }
    const name = payload.name ?? '';
    return {
      id: payload.id,
      username: payload.email?.split('@')[0] || name.toLowerCase(),
      role,
      name,
      email: payload.email,
    };
  } catch (error) {
    console.error('Error decoding token:', error);
    return null;
  }
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {    // eslint-disable-line react-refresh/only-export-components
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(() => {
    const stored = localStorage.getItem('user');
    const token = localStorage.getItem('token');
    if (!stored || !token) return null;
    const saved = JSON.parse(stored) as User;
    // Re-read the token: names saved before the UTF-8 fix are mojibake.
    const fromToken = userFromToken(token);
    return fromToken ? { ...fromToken, avatar: saved.avatar ?? null, permissions: saved.permissions } : saved;
  });

  const [meLoaded, setMeLoaded] = useState(false);

  const remember = useCallback((next: User | null) => {
    setUser(next);
    if (next) localStorage.setItem('user', JSON.stringify(next));
  }, []);

  // The token only carries what was true at sign-in; the avatar (and any
  // rename) comes from the server.
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setMeLoaded(false);
    systemAuthService
      .me()
      .then((me) => {
        if (cancelled || !me) return;
        setUser((current) => {
          if (!current || current.id !== userId) return current;
          const next = {
            ...current,
            name: me.fullName || current.name,
            avatar: me.avatar ?? null,
            ...(Array.isArray(me.permissions) && { permissions: me.permissions as PageKey[] }),
          };
          localStorage.setItem('user', JSON.stringify(next));
          return next;
        });
      })
      .catch(() => {
        // Keep what the token says; the avatar falls back to the default.
      })
      .finally(() => {
        if (!cancelled) setMeLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const signInWithTokens = (token: string, refreshToken?: string): User | null => {
    const userData = userFromToken(token);
    if (!userData) return null;
    remember(userData);
    localStorage.setItem('token', token);
    if (refreshToken) localStorage.setItem('refreshToken', refreshToken);
    return userData;
  };

  const login = async (email: string, password: string): Promise<User | null> => {
    try {
      const response = await systemAuthService.login({
        email: email.trim(),
        password,
      });

      if (!response.token) return null;
      return signInWithTokens(response.token, response.refreshToken);
    } catch (error) {
      console.error('Login error:', error);
      return null;
    }
  };

  const logout = async (): Promise<void> => {
    try {
      await systemAuthService.logout();
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setUser(null);
      localStorage.removeItem('user');
      localStorage.removeItem('token');
      localStorage.removeItem('refreshToken');
    }
  };

  const hasAccess = (requiredRoles: UserRole[]): boolean => {
    if (!user) return false;
    return requiredRoles.includes(user.role);
  };

  const can = useCallback(
    (page: PageKey): boolean => {
      if (!user) return false;
      if (hasFullAccess(user.role)) return true;
      if (page === 'employees') return false;
      return (user.permissions ?? roleDefaults(user.role)).includes(page);
    },
    [user],
  );

  const setAvatar = useCallback(
    (avatar: string | null) => {
      if (user) remember({ ...user, avatar });
    },
    [user, remember],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        signInWithTokens,
        logout,
        hasAccess,
        can,
        permissionsReady: !user || hasFullAccess(user.role) || meLoaded,
        setAvatar,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
