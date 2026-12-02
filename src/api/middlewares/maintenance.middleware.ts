import { Injectable, NestMiddleware } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { Request, Response } from "express";
import { PlatformSettingsService } from "src/core/services/platform_settings.service";

/**
 * Mode maintenance : l'application mobile reçoit une réponse 503 explicite.
 * L'espace entreprise et la console d'administration restent accessibles.
 */
@Injectable()
export class MaintenanceMiddleware implements NestMiddleware {
    private settings?: PlatformSettingsService;

    constructor(private readonly moduleRef: ModuleRef) {}

    async use(req: Request, res: Response, next: () => void) {
        if (!this.settings) {
            this.settings = await this.moduleRef.resolve(PlatformSettingsService, undefined, { strict: false });
        }
        try {
            const s = await this.settings.get();
            if (s.maintenance_mode) {
                return res.status(503).json({
                    success: false,
                    code: 'maintenance',
                    title: 'Maintenance en cours 🛠️',
                    message: s.maintenance_message,
                    content: null,
                });
            }
        } catch (e) {
            // Réglages illisibles : on ne bloque pas l'application.
        }
        return next();
    }
}
