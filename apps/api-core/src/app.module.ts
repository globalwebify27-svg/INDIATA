import { GeographyModule } from "./modules/geography/geography.module";
import { StorageModule } from "./modules/storage/storage.module";
import { Module, NestModule, MiddlewareConsumer } from "@nestjs/common";
import { APP_GUARD, APP_INTERCEPTOR, APP_FILTER } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { PrismaModule } from "./prisma/prisma.module";
import { RedisModule } from "./redis/redis.module";
import { HealthModule } from "./modules/health/health.module";
import { AuthModule } from "./modules/auth/auth.module";
import { OrganizationsModule } from "./modules/organizations/organizations.module";
import { VotersModule } from "./modules/voters/voters.module";
import { BoothsModule } from "./modules/booths/booths.module";
import { SurveysModule } from "./modules/surveys/surveys.module";
import { PollingModule } from "./modules/polling/polling.module";
import { CampaignsModule } from "./modules/campaigns/campaigns.module";
import { DistributorModule } from "./modules/distributor/distributor.module";
import { SubscriptionsModule } from "./modules/subscriptions/subscriptions.module";
import { ReportsModule } from "./modules/reports/reports.module";
import { SettingsModule } from "./modules/settings/settings.module";
import { KaryakartaNotificationsModule } from "./modules/karyakarta-notifications/karyakarta-notifications.module";
import { ElectoralRollsModule } from "./modules/electoral-rolls/electoral-rolls.module";
import { HouseholdsModule } from "./modules/households/households.module";
import { HarkatModule } from "./modules/harkat/harkat.module";
import { KnowledgeCenterModule } from "./modules/knowledge-center/knowledge-center.module";
import { BriefingsModule } from "./modules/briefings/briefings.module";
import { ComplianceModule } from "./modules/compliance/compliance.module";
import { PhoneBookModule } from "./modules/phone-book/phone-book.module";
import { VoiceSyncModule } from "./modules/voice-sync/voice-sync.module";
import { AiAssistantModule } from "./modules/ai-assistant/ai-assistant.module";
import { NewVoterRegistrationsModule } from "./modules/new-voter-registrations/new-voter-registrations.module";
import { SuperAdminModule } from "./modules/superadmin/superadmin.module";
import { PlatformSettingsModule } from "./modules/platform-settings/platform-settings.module";
import { NotificationsControlModule } from "./modules/notifications-control/notifications-control.module";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { RolesGuard } from "./common/guards/roles.guard";
import { FeatureAccessGuard } from "./common/guards/feature-access.guard";
import { TransformInterceptor } from "./common/interceptors/transform.interceptor";
import { LoggingInterceptor } from "./common/interceptors/logging.interceptor";
import { TimeoutInterceptor } from "./common/interceptors/timeout.interceptor";
import { IdempotencyInterceptor } from "./common/interceptors/idempotency.interceptor";
import { GlobalHttpExceptionFilter } from "./common/filters/http-exception.filter";
import { RequestIdMiddleware } from "./common/middleware/request-id.middleware";

@Module({
  imports: [
    GeographyModule,
    StorageModule,
    PrismaModule,
    RedisModule,
    ThrottlerModule.forRoot([
      {
        name: "default",
        ttl: 60000,
        limit: 120,
      },
    ]),
    HealthModule,
    AuthModule,
    OrganizationsModule,
    VotersModule,
    BoothsModule,
    SurveysModule,
    PollingModule,
    CampaignsModule,
    DistributorModule,
    SubscriptionsModule,
    ReportsModule,
    SettingsModule,
    KaryakartaNotificationsModule,
    ElectoralRollsModule,
    HouseholdsModule,
    HarkatModule,
    KnowledgeCenterModule,
    BriefingsModule,
    ComplianceModule,
    PhoneBookModule,
    VoiceSyncModule,
    AiAssistantModule,
    NewVoterRegistrationsModule,
    SuperAdminModule,
    PlatformSettingsModule,
    NotificationsControlModule,
  ],
  providers: [
    // Deny-by-default global JWT authentication guard
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    // Global Role-based authorization guard
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    // Global Candidate Feature Entitlements & Karyakarta Delegated Access guard
    {
      provide: APP_GUARD,
      useClass: FeatureAccessGuard,
    },
    // Global Rate Limiting guard (120 req/min default; tighter on auth routes)
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    // Global Request Timeout guard (25s default; skips SSE streams)
    {
      provide: APP_INTERCEPTOR,
      useClass: TimeoutInterceptor,
    },
    // Optional Idempotency-Key deduplication via Redis for offline/retry safety
    {
      provide: APP_INTERCEPTOR,
      useClass: IdempotencyInterceptor,
    },
    // Global response standardizer: { success, statusCode, message, data, meta, timestamp, requestId }
    {
      provide: APP_INTERCEPTOR,
      useClass: TransformInterceptor,
    },
    // Global structured HTTP logging
    {
      provide: APP_INTERCEPTOR,
      useClass: LoggingInterceptor,
    },
    // Global error response standardizer: { success: false, statusCode, message, error, timestamp, requestId }
    {
      provide: APP_FILTER,
      useClass: GlobalHttpExceptionFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes("*");
  }
}
