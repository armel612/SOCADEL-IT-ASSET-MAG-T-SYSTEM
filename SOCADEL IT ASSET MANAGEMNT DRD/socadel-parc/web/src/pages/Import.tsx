import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { ErrorMessage, errorText, Success } from '../ui';

interface ImportResult {
  applied: boolean;
  created: number;
  updated: number;
  unchanged: number;
  errorCount: number;
  errors: { row: number; message: string }[];
}

export function Import() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(apply: boolean) {
    if (!file) return;
    setBusy(true);
    setError('');
    const body = new FormData();
    body.append('file', file);
    try {
      setResult(await api(`/people/import${apply ? '?apply=true' : ''}`, { method: 'POST', body }));
    } catch (e) {
      setResult(null);
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p>
        <Link to="/">Retour aux personnes</Link>
      </p>
      <h1>Importer la liste Excel</h1>
      <p>
        Cinq colonnes sur la première ligne : nom d’utilisateur, nom complet, fonction, direction,
        localisation. <a href="/api/people/import/template">Télécharger le modèle vide</a>
      </p>
      <p>Réimporter le fichier met les fiches à jour. Personne n’est supprimé.</p>

      <label className="field">
        <span>Fichier Excel (.xlsx)</span>
        <input
          type="file"
          accept=".xlsx"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setResult(null);
            setError('');
          }}
        />
      </label>
      <ErrorMessage>{error}</ErrorMessage>

      {!result && (
        <button disabled={!file || busy} onClick={() => send(false)}>
          {busy ? 'Lecture…' : 'Vérifier le fichier'}
        </button>
      )}

      {result && (
        <section aria-live="polite">
          <h2>{result.applied ? 'Import terminé' : 'Avant d’importer'}</h2>
          <dl className="counts">
            <div>
              <dt>{result.applied ? 'Ajoutées' : 'À ajouter'}</dt>
              <dd>{result.created}</dd>
            </div>
            <div>
              <dt>{result.applied ? 'Mises à jour' : 'À mettre à jour'}</dt>
              <dd>{result.updated}</dd>
            </div>
            <div>
              <dt>Inchangées</dt>
              <dd>{result.unchanged}</dd>
            </div>
            <div>
              <dt>Lignes ignorées</dt>
              <dd>{result.errorCount}</dd>
            </div>
          </dl>

          {result.errorCount > 0 && (
            <ul className="problems">
              {result.errors.map((e) => (
                <li key={e.row}>
                  Ligne {e.row} : {e.message}
                </li>
              ))}
              {result.errorCount > result.errors.length && (
                <li>Et {result.errorCount - result.errors.length} autres lignes.</li>
              )}
            </ul>
          )}

          {result.applied ? (
            <Success>La liste est à jour.</Success>
          ) : result.created + result.updated === 0 ? (
            <p>Rien à importer : la liste est déjà à jour.</p>
          ) : (
            <button disabled={busy} onClick={() => send(true)}>
              {busy ? 'Import…' : `Importer ${result.created + result.updated} fiche(s)`}
            </button>
          )}
        </section>
      )}
    </>
  );
}
