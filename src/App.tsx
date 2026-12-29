import React, { Suspense, lazy, useEffect } from 'react';
import { AuthProvider } from './context/AuthContext';
import { isPortalPathname, useLocationState } from './lib/router';
import { ItTeamNoticePage } from './pages/ItTeamNoticePage';

const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const SignupPage = lazy(() => import('./pages/SignupPage').then((m) => ({ default: m.SignupPage })));
const AccountPage = lazy(() => import('./pages/AccountPage').then((m) => ({ default: m.AccountPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const DelegateApplicationPage = lazy(() =>
  import('./pages/DelegateApplicationPage').then((m) => ({ default: m.DelegateApplicationPage }))
);

const RouteView: React.FC = () => {
  const { pathname } = useLocationState();
  const isPortal = isPortalPathname(pathname);

  useEffect(() => {
    document.documentElement.classList.toggle('is-portal-route', isPortal);
    window.__veritasSetPortalMode?.(isPortal, { skipIntro: !isPortal });
  }, [isPortal]);

  if (!isPortal) {
    return <ItTeamNoticePage />;
  }

  return (
    <AuthProvider>
      <Suspense fallback={null}>
        {pathname === '/login' ? <LoginPage /> : null}
        {pathname === '/signup' ? <SignupPage /> : null}
        {pathname === '/account' ? <AccountPage /> : null}
        {pathname === '/admin' ? <AdminPage /> : null}
        {pathname === '/delegate-application' ? <DelegateApplicationPage /> : null}
      </Suspense>
    </AuthProvider>
  );
};

export function App() {
  return <RouteView />;
}

export default App;
