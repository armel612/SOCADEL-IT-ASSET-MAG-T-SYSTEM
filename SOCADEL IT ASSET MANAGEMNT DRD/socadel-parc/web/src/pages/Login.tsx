import { api, User } from '../api';
import { ErrorMessage, Field, useSubmit } from '../ui';

export function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const { busy, error, onSubmit } = useSubmit(async (data) => {
    const result = await api<{ user: User }>('/auth/login', {
      method: 'POST',
      body: { username: data.get('username'), password: data.get('password') },
    });
    onLogin(result.user);
  });

  return (
    <main className="gate">
      <h1>Parc informatique</h1>
      <p>Magasin du service informatique SOCADEL</p>
      <form onSubmit={onSubmit}>
        <Field
          label="Identifiant"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          required
        />
        <Field
          label="Mot de passe"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <ErrorMessage>{error}</ErrorMessage>
        <button disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
      </form>
    </main>
  );
}
