import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, User } from '../api';
import { ErrorMessage, errorText } from '../ui';

interface Person {
  id: number;
  domainName: string;
  fullName: string;
  jobTitle: string;
  department: string;
  location: string;
}

export function People({ user }: { user: User }) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ items: Person[]; total: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    // Attend la fin de la frappe et annule la recherche précédente.
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await api<{ items: Person[]; total: number }>(
          `/people?q=${encodeURIComponent(query)}`,
          { signal: controller.signal },
        );
        setResult(data);
        setError('');
      } catch (e) {
        if (!controller.signal.aborted) setError(errorText(e));
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const admin = user.role === 'ADMIN';

  return (
    <>
      <div className="title">
        <h1>Personnes</h1>
        {admin && (
          <Link className="button secondary" to="/personnes/import">
            Importer la liste Excel
          </Link>
        )}
      </div>

      <label className="field">
        <span>Rechercher un nom ou un identifiant</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoCapitalize="none"
        />
      </label>
      <ErrorMessage>{error}</ErrorMessage>

      {result && result.total === 0 && (
        <p>
          {query
            ? 'Aucune personne ne correspond. Essayez un autre nom ou une partie du nom.'
            : admin
              ? 'La liste est vide. Importez le fichier Excel des utilisateurs.'
              : 'La liste est vide. Demandez à l’administrateur de l’importer.'}
        </p>
      )}

      {result && result.total > 0 && (
        <>
          <p className="muted" role="status">
            {result.total === 1 ? '1 personne' : `${result.total} personnes`}
            {result.total > result.items.length &&
              `, les ${result.items.length} premières sont affichées`}
          </p>
          <ul className="rows">
            {result.items.map((person) => (
              <li key={person.id}>
                <strong>{person.fullName}</strong>
                <span>{[person.jobTitle, person.department].filter(Boolean).join(', ')}</span>
                <span className="muted">{person.location}</span>
                <code>{person.domainName}</code>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
