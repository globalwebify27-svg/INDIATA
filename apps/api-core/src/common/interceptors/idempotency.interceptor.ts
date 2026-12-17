import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Optional,
} from "@nestjs/common";
import { Observable, of } from "rxjs";
import { tap } from "rxjs/operators";
import { Request } from "express";
import { RedisService } from "../../redis/redis.service";

/**
 * Honors optional `Idempotency-Key` headers on mutating requests (POST/PATCH/PUT)
 * to guarantee mobile offline retries & bulk chunk retries never double-write.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly ttlSeconds = 86400; // 24 hours

  constructor(@Optional() private readonly redis?: RedisService) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const req = context.switchToHttp().getRequest<Request>();
    if (!req || !["POST", "PUT", "PATCH"].includes(req.method)) {
      return next.handle();
    }

    const rawKey = req.headers["idempotency-key"];
    const idemKey = Array.isArray(rawKey) ? rawKey[0] : rawKey;
    if (!idemKey || !idemKey.trim() || !this.redis?.isAvailable) {
      return next.handle();
    }

    const orgScope =
      (req as Request & { user?: { organizationId?: string } }).user
        ?.organizationId || "public";
    const cacheKey = `idem:${orgScope}:${req.method}:${req.originalUrl}:${idemKey.trim()}`;

    const cached = await this.redis.getJson<unknown>(cacheKey);
    if (cached !== null) {
      return of(cached);
    }

    return next.handle().pipe(
      tap((responseBody) => {
        void this.redis?.setJson(cacheKey, responseBody, this.ttlSeconds);
      }),
    );
  }
}
