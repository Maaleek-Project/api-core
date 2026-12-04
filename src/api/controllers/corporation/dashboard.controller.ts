import { Controller, Get, Req, Res, UseGuards } from "@nestjs/common";
import { Response } from "express";
import { DashboardFeature } from "src/app/features/manager/dashboard.feature";
import { EntityType } from "src/core/decorators/entity_type.decorator";
import { EntityTypeGuard } from "src/core/guards/entity_type.guard";

/** Tableau de bord de l'espace entreprise (Maaleek Business). */
@UseGuards(EntityTypeGuard)
@Controller('dashboard')
export class DashboardController {

    constructor(private readonly feature: DashboardFeature) {}

    private static send(res: Response, result: { code: string }) {
        const statusMap: Record<string, number> = { success: 200, bad_request: 400, unauthorized: 401, conflict: 409, not_found: 404, internal_error: 500 };
        return res.status(statusMap[result.code] ?? 500).json(result);
    }

    @EntityType(['Company'])
    @Get('kpis')
    async kpis(@Req() req: Request, @Res() res: Response) {
        return DashboardController.send(res, await this.feature.kpis(req['user']));
    }

    @EntityType(['Company'])
    @Get('employee-growth')
    async employeeGrowth(@Req() req: Request, @Res() res: Response) {
        return DashboardController.send(res, await this.feature.employeeGrowth(req['user']));
    }

    @EntityType(['Company'])
    @Get('ad-views')
    async adViews(@Req() req: Request, @Res() res: Response) {
        return DashboardController.send(res, await this.feature.adViews(req['user']));
    }

    @EntityType(['Company'])
    @Get('activity')
    async activity(@Req() req: Request, @Res() res: Response) {
        return DashboardController.send(res, await this.feature.activity(req['user']));
    }
}
