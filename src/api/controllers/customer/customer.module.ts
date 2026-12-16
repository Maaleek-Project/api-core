import { SmsService } from "src/core/services/sms.service";
import { ReferralFeature } from "src/app/features/shared/referral.feature";
import { PlatformSettingsService } from "src/core/services/platform_settings.service";
import { Module } from "@nestjs/common";
import { UserController } from "./user.controller";
import { AccountRepo } from "src/app/repo/account_repo";
import { UserRepo } from "src/app/repo/user_repo";
import { PrismaService } from "src/prisma.service";
import { AuthentificationService } from "src/core/services/authenfication.service";
import { SettingFeature } from "src/app/features/customer/setting.feature";
import { MainFeature } from "src/app/features/customer/main.feature";
import { MainController } from "./main.controller";
import { NotificationRepo } from "src/app/repo/notification_repo";
import { ExchangeRequestRepo } from "src/app/repo/exchange_request_repo";
import { FirebaseService } from "src/core/services/firebase.service";
import { BusinessCardRepo } from "src/app/repo/business_card_repo";
import { BusinessCardViewRepo } from "src/app/repo/business_card_view_repo";
import { R2Service } from "src/core/services/r2.service";
import { CompanyRepo } from "src/app/repo/company_repo";
import { SubscriberRepo } from "src/app/repo/subscriber_repo";
import { GamificationRepo } from "src/app/repo/gamification_repo";
import { GamificationFeature } from "src/app/features/shared/gamification.feature";
import { ContactRelationRepo } from "src/app/repo/contact_relation_repo";
import { RelationFeature } from "src/app/features/customer/relation.feature";
import { RelationshipJobs } from "src/app/jobs/relationship.jobs";
import { JobLockService } from "src/core/services/job_lock.service";

@Module({
    imports : [],
    controllers : [UserController, MainController],
    providers : [
        ReferralFeature,
        SmsService,
        PlatformSettingsService,
        AccountRepo,
        UserRepo,
        NotificationRepo,
        ExchangeRequestRepo,
        BusinessCardRepo,
        BusinessCardViewRepo,
        PrismaService,
        MainFeature,
        SettingFeature,
        AuthentificationService,
        CompanyRepo,
        SubscriberRepo,
        R2Service,
        FirebaseService,
        GamificationRepo,
        GamificationFeature,
        ContactRelationRepo,
        RelationFeature,
        RelationshipJobs,
        JobLockService,
    ]
})
export class UserModule {}