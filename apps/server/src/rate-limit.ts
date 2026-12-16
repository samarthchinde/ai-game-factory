import { AppError } from './errors.js';

export class IpRateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  check(ip: string): void {
    const now = Date.now();
    const entry = this.hits.get(ip);
    if (!entry || now >= entry.resetAt) {
      this.hits.set(ip, { count: 1, resetAt: now + this.windowMs });
      return;
    }
    entry.count += 1;
    if (entry.count > this.maxRequests) {
      throw new AppError(429, 'RATE_LIMITED', 'Too many requests; please wait a moment and try again.');
    }
  }
}

