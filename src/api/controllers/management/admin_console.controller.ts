import { Body, Controller, Get, Param, Post, Put, Query, Req, Res, UseGuards } from "@nestjs/common";
import { Response } from "express";
import { BroadcastContext, ModerateAdvertisingContext, NotifyUserContext, SmsCampaignContext, UpdatePlatformSettingsContext } from "src/app/context/console.context";
import { ConsoleFeature } from "src/app/features/administrator/console.feature";
import { EntityType } from "src/core/decorators/entity_type.decorator";
import { EntityTypeGuard } from "src/core/guards/entity_type.guard";

const STATUS: Record<string, number> = { success: 200, bad_request: 400, payment_required: 402, not_found: 404, conflict: 409, internal_error: 500 };

/** Console d'administration : réglages, validation des publicités, notifications. */
@UseGuards(EntityTypeGuard)
@Controller('admin-console')
export class AdminConsoleController {

    constructor(private readonly feature: ConsoleFeature) {}

    private send(res: Response, result: { code: string }) {
        return res.status(STATUS[result.code] ?? 500).json(result);
    }

    @EntityType(['Manager'])
    @Get('settings')
    async settings(@Res() res: Response) {
        return this.send(res, await this.feature.getSettings());
    }

    @EntityType(['Manager'])
    @Put('settings')
    async updateSettings(@Body() context: UpdatePlatformSettingsContext, @Res() res: Response) {
        return this.send(res, await this.feature.updateSettings(context));
    }

    @EntityType(['Manager'])
    @Get('moderation')
    async moderationQueue(@Query('status') status: string, @Res() res: Response) {
        return this.send(res, await this.feature.moderationQueue(status === 'rejected' ? 'rejected' : 'pending'));
    }

    @EntityType(['Manager'])
    @Put('moderation/:id')
    async moderate(@Param('id') id: string, @Body() context: ModerateAdvertisingContext, @Res() res: Response) {
        return this.send(res, await this.feature.moderate(id, context.decision, context.note));
    }

    @EntityType(['Manager'])
    @Post('broadcast')
    async broadcast(@Body() context: BroadcastContext, @Req() req: Request, @Res() res: Response) {
        return this.send(res, await this.feature.broadcast(context, req['user'].id));
    }

    @EntityType(['Manager'])
    @Post('notify')
    async notify(@Body() context: NotifyUserContext, @Req() req: Request, @Res() res: Response) {
        return this.send(res, await this.feature.notifyOne(context, req['user'].id));
    }

    @EntityType(['Manager'])
    @Get('recipients')
    async recipients(@Query('q') q: string, @Res() res: Response) {
        return this.send(res, await this.feature.searchRecipients(q));
    }

    @EntityType(['Manager'])
    @Get('broadcasts')
    async history(@Res() res: Response) {
        return this.send(res, await this.feature.broadcastHistory());
    }

    // ── SMS (Wassoya) ──

    @EntityType(['Manager'])
    @Get('sms/balance')
    async smsBalance(@Res() res: Response) {
        return this.send(res, await this.feature.smsBalance());
    }

    @EntityType(['Manager'])
    @Post('sms/estimate')
    async smsEstimate(@Body() context: SmsCampaignContext, @Res() res: Response) {
        return this.send(res, await this.feature.smsEstimate(context));
    }

    @EntityType(['Manager'])
    @Post('sms/campaigns')
    async smsCampaign(@Body() context: SmsCampaignContext, @Req() req: Request, @Res() res: Response) {
        return this.send(res, await this.feature.smsCampaign(context, req['user'].id));
    }

    @EntityType(['Manager'])
    @Get('sms/campaigns')
    async smsCampaigns(@Res() res: Response) {
        return this.send(res, await this.feature.smsCampaigns());
    }
}
