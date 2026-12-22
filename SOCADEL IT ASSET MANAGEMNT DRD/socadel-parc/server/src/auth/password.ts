import * as argon2 from 'argon2';
import { randomInt } from 'node:crypto';

export const PASSWORD_MIN_LENGTH = 10;

export const hashPassword = (password: string) => argon2.hash(password, { type: argon2.argon2id });

export const verifyPassword = (hash: string, password: string) => argon2.verify(hash, password);

// Sans caractères ambigus (0/O, 1/l/I) : le mot de passe est recopié à la main.
const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function temporaryPassword(length = 14): string {
  return Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
}

export const normalizeUsername = (username: string) => username.trim().toLowerCase();
