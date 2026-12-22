import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_USER = 5;
// Plus large : derrière Docker sur Windows, les clients peuvent partager une adresse.
const MAX_PER_IP = 50;

interface Counter {
  count: number;
  resetAt: number;
}

/** Limite des tentatives de connexion (en mémoire : un seul serveur). */
@Injectable()
export class LoginThrottle {
  private readonly counters = new Map<string, Counter>();

  /** Compte la tentative AVANT la vérification, pour résister aux essais en parallèle. */
  consume(ip: string, username: string) {
    const user = this.counter(`user:${ip}|${username}`);
    const address = this.counter(`ip:${ip}`);
    if (user.count >= MAX_PER_USER || address.count >= MAX_PER_IP) {
      throw new HttpException(
        'Trop de tentatives. Réessayez dans 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    user.count++;
    address.count++;
  }

  succeeded(ip: string, username: string) {
    this.counters.delete(`user:${ip}|${username}`);
    const address = this.counters.get(`ip:${ip}`);
    if (address) address.count--;
  }

  private counter(key: string): Counter {
    const now = Date.now();
    if (this.counters.size > 1000) {
      for (const [k, c] of this.counters) if (c.resetAt <= now) this.counters.delete(k);
    }
    let counter = this.counters.get(key);
    if (!counter || counter.resetAt <= now) {
      counter = { count: 0, resetAt: now + WINDOW_MS };
      this.counters.set(key, counter);
    }
    return counter;
  }
}
