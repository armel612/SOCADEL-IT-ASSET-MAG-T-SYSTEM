import { FormEvent, InputHTMLAttributes, ReactNode, useId, useState } from 'react';
import { ApiError } from './api';

export const errorText = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Une erreur inattendue est survenue.';

/** Envoie un formulaire en gérant l'attente et le message d'erreur. */
export function useSubmit(action: (data: FormData, form: HTMLFormElement) => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    try {
      await action(new FormData(form), form);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, onSubmit };
}

export function Field({
  label,
  help,
  ...input
}: { label: string; help?: string } & InputHTMLAttributes<HTMLInputElement>) {
  // L'aide est une description du champ, pas une partie de son nom (lecteurs d'écran).
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-describedby={help ? `${id}-help` : undefined} {...input} />
      {help && <small id={`${id}-help`}>{help}</small>}
    </div>
  );
}

export const ErrorMessage = ({ children }: { children: ReactNode }) =>
  children ? (
    <p className="message error" role="alert">
      {children}
    </p>
  ) : null;

export const Success = ({ children }: { children: ReactNode }) =>
  children ? (
    <p className="message success" role="status">
      {children}
    </p>
  ) : null;
