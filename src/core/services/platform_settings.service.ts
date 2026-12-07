import { Injectable } from "@nestjs/common";
import { PlatformSetting } from "@prisma/client";
import { PrismaService } from "src/prisma.service";

const DEFAULT_ID = 'default';
/** Durée du cache local : les autres réplicas voient un changement en 10 s au plus. */
const CACHE_MS = 10_000;

export type PlatformSettingsPatch = Partial<Pick<PlatformSetting,
    'maintenance_mode' | 'maintenance_message' | 'registration_open' | 'ads_validation' | 'admin_two_factor'
    | 'app_latest_version' | 'app_min_version' | 'app_update_message'>>;

/** Réglages globaux pilotés depuis la console d'administration. */
@Injectable()
export class PlatformSettingsService {
    private cache: { value: PlatformSetting; at: number } | null = null;

    constructor(private readonly prisma: PrismaService) {}

    async get(): Promise<PlatformSetting> {
        if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.value;
        const value = await this.prisma.platformSetting.upsert({
            where: { id: DEFAULT_ID },
            update: {},
            create: { id: DEFAULT_ID },
        });
        this.cache = { value, at: Date.now() };
        return value;
    }

    async update(patch: PlatformSettingsPatch): Promise<PlatformSetting> {
        const value = await this.prisma.platformSetting.upsert({
            where: { id: DEFAULT_ID },
            update: patch,
            create: { id: DEFAULT_ID, ...patch },
        });
        this.cache = { value, at: Date.now() };
        return value;
    }
}
