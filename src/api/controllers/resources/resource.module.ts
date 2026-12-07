import { Module } from "@nestjs/common";
import { ResourceController } from "./resource.controller";
import { RepoModule } from "src/app/repo/repo.module";
import { ResourceFeature } from "src/app/features/shared/resource.feature";
import { PlatformSettingsService } from "src/core/services/platform_settings.service";

@Module({
    imports: [
        RepoModule
    ],
    controllers: [
        ResourceController,
    ],
    providers: [
        ResourceFeature,
        PlatformSettingsService,
    ],
})
export class ResourceModule {}