import { CompanyQrService } from "src/core/services/company_qr.service";
import { ReminderRepo } from "src/app/repo/reminder_repo";
import { PlatformSettingsService } from "src/core/services/platform_settings.service";
import { ShareRepo } from "src/app/repo/share_repo";
import { NetworkNotifier } from "src/app/features/shared/network_notifier";
import { NotificationRepo } from "src/app/repo/notification_repo";
import { DashboardController } from "./dashboard.controller";
import { DashboardRepo } from "src/app/repo/dashboard_repo";
import { DashboardFeature } from "src/app/features/manager/dashboard.feature";
import { AdvertisingJobs } from "src/app/jobs/advertising.jobs";
import { JobLockService } from "src/core/services/job_lock.service";
import { Module } from "@nestjs/common";
import { WorkerFeature } from "src/app/features/manager/worker.feature";
import { WorkerController } from "./worker.controller";
import { AccountRepo } from "src/app/repo/account_repo";
import { UserRepo } from "src/app/repo/user_repo";
import { CompanyRepo } from "src/app/repo/company_repo";
import { ResourceRepo } from "src/app/repo/resource_repo";
import { PrismaService } from "src/prisma.service";
import { WorkerRepo } from "src/app/repo/worker_repo";
import { AuthentificationService } from "src/core/services/authenfication.service";
import { FirebaseService } from "src/core/services/firebase.service";
import { SettingFeature } from "src/app/features/manager/setting.feature";
import { SettingController } from "./setting.controller";
import { R2Service } from "src/core/services/r2.service";
import { AdvertisingFeature } from "src/app/features/manager/advertising.feature";
import { AdvertisingController } from "./advertising.controller";
import { AdvertisingRepo } from "src/app/repo/advertising_repo";
import { AdvertisingViewRepo } from "src/app/repo/advertising_view_repo";
import { BusinessCardRepo } from "src/app/repo/business_card_repo"

@Module({
    imports: [],
    controllers: [WorkerController, SettingController, AdvertisingController, DashboardController],
    providers: [
        CompanyQrService,
        ReminderRepo,
        PlatformSettingsService,
        AccountRepo,
        UserRepo,
        CompanyRepo,
        ResourceRepo,
        WorkerRepo,
        PrismaService,
        WorkerFeature,
        ShareRepo,
        NetworkNotifier,
        NotificationRepo,
        AuthentificationService,
        FirebaseService,
        R2Service,
        SettingFeature,
        AdvertisingFeature,
        AdvertisingRepo,
        AdvertisingViewRepo,
        BusinessCardRepo,
        AdvertisingJobs,
        DashboardRepo,
        DashboardFeature,
        JobLockService,
    ],

})
export class CorporateModule {}