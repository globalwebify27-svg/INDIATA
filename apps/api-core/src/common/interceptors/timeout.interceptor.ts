import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  RequestTimeoutException,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Observable, throwError, TimeoutError } from "rxjs";
import { catchError, timeout } from "rxjs/operators";
import { Request } from "express";

export const SKIP_TIMEOUT_KEY = "skipRequestTimeout";
export const SkipTimeout = () => SetMetadata(SKIP_TIMEOUT_KEY, true);

/**
 * Enforces an upper bound (default 25s) on HTTP handlers so hung DB queries
 * or downstream calls cannot exhaust Node.js event loops or MySQL pool slots.
 */
@Injectable()
export class TimeoutInterceptor implements NestInterceptor {
  private readonly defaultTimeoutMs = 25000;

  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_TIMEOUT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest<Request>();
    const accept = req?.headers?.accept || "";
    if (typeof accept === "string" && accept.includes("text/event-stream")) {
      return next.handle();
    }

    return next.handle().pipe(
      timeout(this.defaultTimeoutMs),
      catchError((err: unknown) => {
        if (err instanceof TimeoutError) {
          return throwError(
            () =>
              new RequestTimeoutException(
                "Request timed out. Please narrow your filter or try again.",
              ),
          );
        }
        return throwError(() => err);
      }),
    );
  }
}
