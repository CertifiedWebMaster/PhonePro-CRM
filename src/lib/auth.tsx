import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { UserProfile } from '../types';

const BOOTSTRAPPED_ADMIN_EMAIL = 'theycallmedude09@gmail.com';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  error: string;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  firebaseUser: null,
  profile: null,
  authReady: false,
  error: '',
  refreshProfile: async () => {},
});

function toIso(val: unknown): string | undefined {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return typeof val === 'string' ? val : undefined;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [error, setError] = useState('');

  const syncProfile = useCallback(async (user: User) => {
    if (!user.emailVerified) {
      setProfile(null);
      setError('Your email address must be verified before accessing this workspace. Please sign in with a verified Google account.');
      return;
    }
    const path = `users/${user.uid}`;
    try {
      const ref = doc(db, 'users', user.uid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const d = snap.data();
        setProfile({
          uid: String(d.uid || user.uid),
          email: String(d.email || user.email || ''),
          name: String(d.name || user.displayName || 'Team Member'),
          photoUrl: typeof d.photoUrl === 'string' ? d.photoUrl : undefined,
          role: d.role === 'admin' ? 'admin' : 'agent',
          suspended: Boolean(d.suspended),
          commissionRate: typeof d.commissionRate === 'number' ? d.commissionRate : undefined,
          createdAt: toIso(d.createdAt),
          updatedAt: toIso(d.updatedAt),
        });
        setError('');
        return;
      }

      const isBootstrapAdmin =
        user.emailVerified && user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
      const safeName = (user.displayName || user.email?.split('@')[0] || 'Team Member').slice(0, 120);
      const safeEmail = (user.email || '').slice(0, 200);
      const safePhoto = (user.photoURL || '').slice(0, 500);

      const newProfile = {
        uid: user.uid,
        email: safeEmail,
        name: safeName,
        ...(safePhoto ? { photoUrl: safePhoto } : {}),
        role: isBootstrapAdmin ? 'admin' : 'agent',
        suspended: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, newProfile);
      setProfile({
        uid: user.uid,
        email: safeEmail,
        name: safeName,
        photoUrl: safePhoto || undefined,
        role: isBootstrapAdmin ? 'admin' : 'agent',
        suspended: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      setError('');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, path);
      } catch (wrapped) {
        setError(wrapped instanceof Error ? wrapped.message : 'Unable to load workspace profile.');
      }
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await syncProfile(user);
      } else {
        setProfile(null);
        setError('');
      }
      setAuthReady(true);
    });
    return unsub;
  }, [syncProfile]);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await syncProfile(auth.currentUser);
    }
  }, [syncProfile]);

  return (
    <AuthContext.Provider value={{ firebaseUser, profile, authReady, error, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6">
          <div className="surface-panel max-w-lg w-full p-6 space-y-4">
            <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">Workspace error</h1>
            <p className="text-sm text-[var(--text-secondary)] break-words">{this.state.message}</p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => window.location.reload()}
            >
              Reload workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
