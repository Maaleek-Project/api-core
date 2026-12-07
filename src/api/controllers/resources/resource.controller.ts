import { Controller, Get, Query, Res } from "@nestjs/common";
import { Response } from "express";
import { ResourceFeature } from "src/app/features/shared/resource.feature";
import { PlatformSettingsService } from "src/core/services/platform_settings.service";
import { updateStatus } from "src/core/domain/app_version/app_version";

const STORE_URLS: Record<string, string> = {
    android: process.env.ANDROID_STORE_URL ?? 'https://play.google.com/store/apps/details?id=com.saush.maaleek',
    ios: process.env.IOS_STORE_URL ?? '',
};

@Controller('resource')
export class ResourceController {

    constructor(
        private readonly feature: ResourceFeature,
        private readonly settings: PlatformSettingsService,
    ) {}

    /**
     * Version de l'application mobile (public, hors maintenance) :
     * l'app propose ou impose la mise à jour selon la réponse.
     */
    @Get("app-version")
    async appVersion(@Query('platform') platform: string, @Query('current') current: string, @Res() res: Response) {
        try {
            const s = await this.settings.get();
            return res.status(200).json({
                success: true, code: 'success', title: '', message: 'Version de l\'application .',
                content: {
                    latest_version: s.app_latest_version,
                    min_version: s.app_min_version,
                    message: s.app_update_message,
                    store_url: STORE_URLS[platform] ?? STORE_URLS.android,
                    status: current ? updateStatus(current, s.app_latest_version, s.app_min_version) : null,
                },
            });
        } catch (e) {
            return res.status(500).json({ success: false, code: 'internal_error', title: 'Erreur interne', message: 'Version indisponible .', content: null });
        }
    }


    @Get("countries")
    async getCountries(@Res() res: Response) {
        const countries = await this.feature.getCountries();
        const statusMap: Record<string, number> = {
            success: 200, internal_error: 500, bad_request: 400, conflict: 409,
            unauthorized: 401,
            not_found: 404,
        };
        const status = statusMap[countries.code] ?? 500;
        return res.status(status).json(countries);
    }

    @Get("entities")
    async getEntities(@Res() res: Response) {
        const entities = await this.feature.getEntities();
        const statusMap: Record<string, number> = {
            success: 200, internal_error: 500, bad_request: 400, conflict: 409,
            unauthorized: 401,
            not_found: 404,
        };
        const status = statusMap[entities.code] ?? 500;
        return res.status(status).json(entities);
    }

}