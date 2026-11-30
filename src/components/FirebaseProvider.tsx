'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  googleAuthProvider,
  isBootstrappedAdmin,
  testConnection,
} from '@/lib/firebase';
import {
  checkAdminStatus,
  seedCatalogIfEmpty,
  syncUserProfile,
} from '@/lib/firestore-canteen';
import { ErrorBoundary } from '@/components/ErrorBoundary';

interface FirebaseAuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        testConnection().catch(() => {});
        const quickAdmin = isBootstrappedAdmin(nextUser);
        setIsAdmin(quickAdmin);

        try {
          const [verifiedAdmin] = await Promise.all([
            checkAdminStatus(nextUser),
            syncUserProfile(nextUser).catch(() => {}),
          ]);
          setIsAdmin(verifiedAdmin);
          if (verifiedAdmin) {
            await seedCatalogIfEmpty(nextUser).catch(() => {});
          }
        } catch {
          setIsAdmin(quickAdmin);
        }
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const credential = await signInWithPopup(auth, googleAuthProvider);
      return credential.user;
    } catch (err) {
      const message =
        err instanceof Error && err.message.includes('popup-closed-by-user')
          ? 'Sign-in window was closed before completing.'
          : 'Could not complete Google Sign-In. Please allow popups and try again.';
      setAuthError(message);
      return null;
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    try {
      await signOut(auth);
    } catch {
      setAuthError('Could not sign out right now. Please try again.');
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <FirebaseAuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        signingIn,
        authError,
        signInWithGoogle,
        signOutUser,
        clearAuthError,
      }}
    >
      <ErrorBoundary>{children}</ErrorBoundary>
    </FirebaseAuthContext.Provider>
  );
}

export function useFirebaseAuth(): FirebaseAuthContextValue {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseProvider');
  }
  return ctx;
}
