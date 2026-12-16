import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './lib/api';
import { navigate, usePath } from './lib/router';
import type { User } from './lib/types';
import { LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/HomePage';
import { LogoMark } from './components/Logo';

interface Session { user: User; setUser: (u: User | null) => void; signOut: () => Promise<void> }
// The editor (TipTap/ProseMirror) is the heaviest part of the bundle: load it only when a document opens.
const DocumentPage = lazy(() => import('./pages/DocumentPage').then((m) => ({ default: m.DocumentPage })));

const SessionCtx = createContext<Session | null>(null);
export const useSession = () => useContext(SessionCtx)!;

export function App() {
  const path = usePath();
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    api<{ user: User }>('/api/auth/me').then((r) => setUser(r.user), () => setUser(null));
  }, []);

  const signOut = useCallback(async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
  }, []);

  if (user === undefined) {
    return <div className="boot"><LogoMark size={40} /></div>;
  }
  if (!user) {
    return <LoginPage onSignedIn={(u) => { setUser(u); if (path === '/login') navigate('/', true); }} />;
  }

  const docMatch = path.match(/^\/d\/([\w-]+)$/);
  return (
    <SessionCtx.Provider value={{ user, setUser, signOut }}>
      {docMatch ? (
        <Suspense fallback={<div className="boot"><LogoMark size={40} /></div>}>
          <DocumentPage key={`${docMatch[1]}:${user.id}`} id={docMatch[1]} />
        </Suspense>
      ) : <HomePage key={user.id} />}
    </SessionCtx.Provider>
  );
}
