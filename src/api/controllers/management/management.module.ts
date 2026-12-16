import { CustomerAccountFeature } from "src/app/features/administrator/user/customer_account.feature";
import { GrowthRepo } from "src/app/repo/growth_repo";
import { ReminderRepo } from "src/app/repo/reminder_repo";
import { AdminConsoleController } from "./admin_console.controller";
import { ConsoleFeature } from "src/app/features/administrator/console.feature";
import { PlatformSettingsService } from "src/core/services/platform_settings.service";
import { SmsService } from "src/core/services/sms.service";
import { AdminDashboardController } from "./admin_dashboard.controller";
import { AdminDashboardFeature } from "src/app/features/administrator/dashboard.feature";
import { AdvertisingViewRepo } from "src/app/repo/advertising_view_repo";
import { ShareRepo } from "src/app/repo/share_repo";
import { Module } from "@nestjs/common";
import { CustomerController } from "./customer.controller";
import { PrismaService } from "src/prisma.service";
import { AccountRepo } from "src/app/repo/account_repo";
import { UserRepo } from "src/app/repo/user_repo";
import { ResourceRepo } from "src/app/repo/resource_repo";
import { AuthentificationService } from "src/core/services/authenfication.service";
import { CompanyController } from "./company.controller";
import { CompanyRepo } from "src/app/repo/company_repo";
import { CustomerFeature } from "src/app/features/administrator/user/customer.feature";
import { CompanyFeature } from "src/app/features/administrator/user/company.feature";
import { PaymentProviderFeature } from "src/app/features/administrator/setting/setup/payment_provider.feature";
import { SetupController } from "./setup.controller";
import { PaymentProviderRepo } from "src/app/repo/payment_provider_repo";
import { CountryFeature } from "src/app/features/administrator/setting/setup/country.feature";
import { SettingFeature } from "src/app/features/administrator/setting/setting.feature";
import { OfferFeature } from "src/app/features/administrator/setting/setup/offer.feature";
import { OfferRepo } from "src/app/repo/offer_repo";
import { R2Service } from "src/core/services/r2.service";
import { NotificationRepo } from "src/app/repo/notification_repo";
import { FirebaseService } from "src/core/services/firebase.service";

@Module({
    imports: [],
    controllers: [
        CustomerController,
        CompanyController,
        SetupController,
        AdminDashboardController,
        AdminConsoleController
    ],
    providers: [
        ReminderRepo,
        GrowthRepo,
        PlatformSettingsService,
        AccountRepo,
        UserRepo,
        CompanyRepo,
        ResourceRepo,
        PaymentProviderRepo,
        NotificationRepo,
        PrismaService,
        OfferRepo,
        CustomerFeature,
        CustomerAccountFeature,
        CompanyFeature,
        ShareRepo,
        SmsService,
        AdvertisingViewRepo,
        AdminDashboardFeature,
        ConsoleFeature,
        CountryFeature,
        SettingFeature,
        PaymentProviderFeature,
        OfferFeature,
        R2Service,
        FirebaseService,
        AuthentificationService
    ],
})
export class ManagementModule {}