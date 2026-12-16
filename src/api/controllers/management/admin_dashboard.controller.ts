import { Controller, Get, Query, Res, UseGuards } from "@nestjs/common";
import { Response } from "express";
import { AdminDashboardFeature } from "src/app/features/administrator/dashboard.feature";
import { EntityType } from "src/core/decorators/entity_type.decorator";
import { EntityTypeGuard } from "src/core/guards/entity_type.guard";

const STATUS: Record<string, number> = { success: 200, bad_request: 400, not_found: 404, internal_error: 500 };

/** Tableau de bord de la console d'administration. */
@UseGuards(EntityTypeGuard)
@Controller('admin-dashboard')
export class AdminDashboardController {

    constructor(private readonly feature: AdminDashboardFeature) {}

    @EntityType(['Manager'])
    @Get('stats')
    async stats(@Res() res: Response) {
        const result = await this.feature.stats();
        return res.status(STATUS[result.code] ?? 500).json(result);
    }

    @EntityType(['Manager'])
    @Get('shares-chart')
    async sharesChart(@Query('filter') filter: string, @Query('from') from: string, @Query('to') to: string, @Res() res: Response) {
        const f = filter === 'month' || filter === 'custom' ? filter : 'week';
        const result = await this.feature.sharesChart(f, from, to);
        return res.status(STATUS[result.code] ?? 500).json(result);
    }

    @EntityType(['Manager'])
    @Get('sharing')
    async sharing(@Res() res: Response) {
        const result = await this.feature.sharing();
        return res.status(STATUS[result.code] ?? 500).json(result);
    }

    @EntityType(['Manager'])
    @Get('relations-chart')
    async relationsChart(@Query('filter') filter: string, @Query('from') from: string, @Query('to') to: string, @Res() res: Response) {
        const f = filter === 'month' || filter === 'custom' ? filter : 'week';
        const result = await this.feature.relationsChart(f, from, to);
        return res.status(STATUS[result.code] ?? 500).json(result);
    }

    @EntityType(['Manager'])
    @Get('growth')
    async growth(@Query('filter') filter: string, @Query('from') from: string, @Query('to') to: string, @Res() res: Response) {
        const f = ['month', 'year', 'custom'].includes(filter) ? (filter as 'month' | 'year' | 'custom') : 'week';
        const result = await this.feature.growthChart(f, from, to);
        return res.status(STATUS[result.code] ?? 500).json(result);
    }

    @EntityType(['Manager'])
    @Get('growth-kpis')
    async growthKpis(@Res() res: Response) {
        const result = await this.feature.growthKpis();
        return res.status(STATUS[result.code] ?? 500).json(result);
    }

    @EntityType(['Manager'])
    @Get('cards-by-company')
    async cardsByCompany(@Res() res: Response) {
        const result = await this.feature.cardsByCompany();
        return res.status(STATUS[result.code] ?? 500).json(result);
    }

    @EntityType(['Manager'])
    @Get('new-users')
    async newUsers(@Query('days') days: string, @Res() res: Response) {
        const result = await this.feature.newUsers(parseInt(days, 10) || 7);
        return res.status(STATUS[result.code] ?? 500).json(result);
    }

    @EntityType(['Manager'])
    @Get('latest-ads')
    async latestAds(@Res() res: Response) {
        const result = await this.feature.latestAds();
        return res.status(STATUS[result.code] ?? 500).json(result);
    }
}
