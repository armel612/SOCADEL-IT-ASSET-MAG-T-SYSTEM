import { useCallback, useEffect, useState } from 'react';
import { api, User } from '../api';
import { ErrorMessage, errorText, Field, useSubmit } from '../ui';

interface Account extends User {
  active: boolean;
}

interface Secret {
  username: string;
  password: string;
}

const roleName = { ADMIN: 'Administrateur', TECHNICIAN: 'Technicien' } as const;

export function Accounts({ user }: { user: User }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [secret, setSecret] = useState<Secret | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setAccounts(await api<Account[]>('/accounts'));
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => void load(), [load]);

  const create = useSubmit(async (data, form) => {
    const result = await api<{ account: Account; temporaryPassword: string }>('/accounts', {
      method: 'POST',
      body: { username: data.get('username'), role: data.get('role') },
    });
    setSecret({ username: result.account.username, password: result.temporaryPassword });
    form.reset();
    await load();
  });

  async function act(action: () => Promise<void>) {
    try {
      await action();
      await load();
    } catch (e) {
      setError(errorText(e));
    }
  }

  const reset = (account: Account) => {
    if (!confirm(`Créer un nouveau mot de passe provisoire pour ${account.username} ?`)) return;
    act(async () => {
      const result = await api<{ temporaryPassword: string }>(
        `/accounts/${account.id}/reset-password`,
        { method: 'POST' },
      );
      setSecret({ username: account.username, password: result.temporaryPassword });
    });
  };

  const setActive = (account: Account, active: boolean) => {
    if (!active && !confirm(`Désactiver le compte ${account.username} ?`)) return;
    act(async () => {
      await api(`/accounts/${account.id}`, { method: 'PATCH', body: { active } });
    });
  };

  return (
    <>
      <h1>Comptes</h1>

      {secret && (
        <section className="label" role="status">
          <p>
            Mot de passe provisoire de <strong>{secret.username}</strong>
          </p>
          <code>{secret.password}</code>
          <p>Notez-le maintenant : il ne sera plus affiché.</p>
          <button className="secondary" onClick={() => setSecret(null)}>
            C’est noté
          </button>
        </section>
      )}
      <ErrorMessage>{error}</ErrorMessage>

      <ul className="rows">
        {accounts.map((account) => (
          <li key={account.id}>
            <strong>{account.username}</strong>
            <span>
              {roleName[account.role]}
              {!account.active
                ? ', désactivé'
                : account.mustChangePassword
                  ? ', mot de passe provisoire'
                  : ''}
            </span>
            {account.id !== user.id && (
              <div className="actions">
                <button className="secondary" onClick={() => reset(account)}>
                  Nouveau mot de passe
                </button>
                <button className="secondary" onClick={() => setActive(account, !account.active)}>
                  {account.active ? 'Désactiver' : 'Réactiver'}
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      <h2>Créer un compte</h2>
      <form onSubmit={create.onSubmit}>
        <Field
          label="Identifiant"
          name="username"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          help="Lettres sans accent, chiffres, point ou tiret."
          required
        />
        <label className="field">
          <span>Rôle</span>
          <select name="role" defaultValue="TECHNICIAN">
            <option value="TECHNICIAN">Technicien</option>
            <option value="ADMIN">Administrateur</option>
          </select>
        </label>
        <ErrorMessage>{create.error}</ErrorMessage>
        <button disabled={create.busy}>Créer le compte</button>
      </form>
    </>
  );
}
