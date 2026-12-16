import { SmsService } from "src/core/services/sms.service";
import { ReferralFeature } from "src/app/features/shared/referral.feature";
import { GamificationFeature } from "src/app/features/shared/gamification.feature";
import { GamificationRepo } from "src/app/repo/gamification_repo";
import { PlatformSettingsService } from "src/core/services/platform_settings.service";
import { Module } from "@nestjs/common";
import { AuthentificationService } from "src/core/services/authenfication.service";
import { AuthentificationController } from "./authentification.controller";
import { RepoModule } from "src/app/repo/repo.module";
import { JwtModule } from "@nestjs/jwt";
import { AuthentificationFeature } from "src/app/features/shared/authentification.feature";
import { FirebaseService } from "src/core/services/firebase.service";

@Module({
    imports: [
        RepoModule,
        JwtModule.register({
            global: true,
            secret: process.env.JWT_SECRET,
            signOptions: { expiresIn: '1d' },
        }),
    ],
    controllers: [
        AuthentificationController
    ],
    providers: [
        PlatformSettingsService,
        AuthentificationFeature,
        ReferralFeature,
        GamificationFeature,
        GamificationRepo,
        AuthentificationService,
        FirebaseService,
        SmsService,
    ],
})
export class AuthentificationModule {}