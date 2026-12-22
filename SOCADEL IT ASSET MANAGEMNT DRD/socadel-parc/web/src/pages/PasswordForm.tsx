import { api, ApiError, User } from '../api';
import { ErrorMessage, Field, useSubmit } from '../ui';

export function PasswordForm({ onChanged }: { onChanged: (user: User) => void }) {
  const { busy, error, onSubmit } = useSubmit(async (data, form) => {
    if (data.get('newPassword') !== data.get('confirmation')) {
      throw new ApiError('Les deux nouveaux mots de passe sont différents.', 400);
    }
    const result = await api<{ user: User }>('/auth/password', {
      method: 'POST',
      body: {
        currentPassword: data.get('currentPassword'),
        newPassword: data.get('newPassword'),
      },
    });
    form.reset();
    onChanged(result.user);
  });

  return (
    <form onSubmit={onSubmit}>
      <Field
        label="Mot de passe actuel"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        required
      />
      <Field
        label="Nouveau mot de passe"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        help="10 caractères au minimum. Une petite phrase est facile à retenir."
        minLength={10}
        required
      />
      <Field
        label="Nouveau mot de passe, encore une fois"
        name="confirmation"
        type="password"
        autoComplete="new-password"
        required
      />
      <ErrorMessage>{error}</ErrorMessage>
      <button disabled={busy}>Enregistrer le mot de passe</button>
    </form>
  );
}
