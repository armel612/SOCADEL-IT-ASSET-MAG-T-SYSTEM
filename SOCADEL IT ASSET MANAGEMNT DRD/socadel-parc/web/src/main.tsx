import '@fontsource/atkinson-hyperlegible-next/latin-400.css';
import '@fontsource/atkinson-hyperlegible-next/latin-700.css';
// Chiffres et lettres bien distincts (0/O, 1/I) pour relire les numéros de série.
import '@fontsource/atkinson-hyperlegible-mono/latin-400.css';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { api, forgetCsrfToken, setSessionLostHandler, User } from './api';
import { Accounts } from './pages/Accounts';
import { Import } from './pages/Import';
import { Login } from './pages/Login';
import { PasswordForm } from './pages/PasswordForm';
import { People } from './pages/People';
import './styles.css';
import { ErrorMessage, errorText, Success } from './ui';

function MyAccount({ user, logout }: { user: User; logout: () => void }) {
  const [changed, setChanged] = useState(false);
  return (
    <>
      <h1>Mon compte</h1>
      <p>
        Connecté en tant que <strong>{user.username}</strong>
      </p>
      <button className="secondary" onClick={logout}>
        Se déconnecter
      </button>
      <h2>Changer de mot de passe</h2>
      <Success>{changed && 'Mot de passe enregistré.'}</Success>
      <PasswordForm onChanged={() => setChanged(true)} />
    </>
  );
}

function App() {
  // undefined : on ne sait pas encore ; null : pas connecté.
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    setSessionLostHandler(() => setUser(null));
    api<User>('/auth/me')
      .then(setUser)
      .catch((e) => {
        if (e.status !== 401) setError(errorText(e));
      });
  }, []);

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
      forgetCsrfToken();
      setUser(null);
    } catch (e) {
      setError(errorText(e));
    }
  }

  if (user === undefined) {
    return (
      <main className="gate">
        <ErrorMessage>{error}</ErrorMessage>
      </main>
    );
  }
  if (!user) return <Login onLogin={setUser} />;

  if (user.mustChangePassword) {
    return (
      <main className="gate">
        <h1>Choisissez votre mot de passe</h1>
        <p>Le mot de passe provisoire ne sert qu’une fois.</p>
        <PasswordForm onChanged={setUser} />
        <button className="secondary" onClick={logout}>
          Se déconnecter
        </button>
      </main>
    );
  }

  const admin = user.role === 'ADMIN';
  return (
    <>
      <header>
        <span>Parc informatique</span>
        <nav>
          <NavLink to="/">Personnes</NavLink>
          {admin && <NavLink to="/comptes">Comptes</NavLink>}
          <NavLink to="/compte">Mon compte</NavLink>
        </nav>
      </header>
      <main>
        <ErrorMessage>{error}</ErrorMessage>
        <Routes>
          <Route path="/" element={<People user={user} />} />
          <Route path="/compte" element={<MyAccount user={user} logout={logout} />} />
          {admin && <Route path="/personnes/import" element={<Import />} />}
          {admin && <Route path="/comptes" element={<Accounts user={user} />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
