// Tous les appels au serveur passent ici : cookie de session et jeton CSRF.

export interface User {
  id: number;
  username: string;
  role: 'ADMIN' | 'TECHNICIAN';
  mustChangePassword: boolean;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

let csrfToken: string | null = null;
let onSessionLost: () => void = () => {};

export const setSessionLostHandler = (handler: () => void) => {
  onSessionLost = handler;
};

async function send(url: string, init: RequestInit) {
  try {
    return await fetch(`/api${url}`, init);
  } catch {
    throw new ApiError('Serveur injoignable. Vérifiez le Wi-Fi puis réessayez.', 0);
  }
}

async function loadCsrfToken() {
  const response = await send('/auth/csrf', {});
  if (!response.ok) throw new ApiError('Le serveur ne répond pas correctement.', response.status);
  csrfToken = (await response.json()).csrfToken;
}

export async function api<T>(
  url: string,
  options: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown; signal?: AbortSignal } = {},
  retried = false,
): Promise<T> {
  const { method = 'GET', body, signal } = options;
  const headers: Record<string, string> = {};
  let payload: BodyInit | undefined;

  if (method !== 'GET') {
    if (!csrfToken) await loadCsrfToken();
    headers['x-csrf-token'] = csrfToken!;
  }
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const response = await send(url, { method, headers, body: payload, signal });
  const data = response.status === 204 ? null : await response.json().catch(() => null);

  if (response.ok) {
    if (data?.csrfToken) csrfToken = data.csrfToken;
    return data as T;
  }
  if (data?.code === 'CSRF' && !retried) {
    csrfToken = null;
    return api<T>(url, options, true);
  }
  // 401 ailleurs que sur la connexion : la session est terminée.
  if (response.status === 401 && url !== '/auth/login') {
    csrfToken = null;
    onSessionLost();
  }
  const message =
    response.status === 413
      ? 'Fichier trop gros (5 Mo au maximum).'
      : Array.isArray(data?.message)
        ? data.message.join(' ')
        : (data?.message ?? 'Le serveur a rencontré un problème. Réessayez.');
  throw new ApiError(message, response.status, data?.code);
}

export const forgetCsrfToken = () => {
  csrfToken = null;
};
