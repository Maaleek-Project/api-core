import { Controller,  Res, UseGuards, Req, Body, Post, Get, Put, Delete, Param, Query } from "@nestjs/common";
import { MainFeature } from "src/app/features/customer/main.feature";
import { companyQrSecret, verifyCompanySignature } from "src/core/domain/company/company_qr";
import { ApiResponseUtil } from "src/app/utils/api-response.util";
import { EntityType } from "src/core/decorators/entity_type.decorator";
import { EntityTypeGuard } from "src/core/guards/entity_type.guard";
import { Response } from "express";
import { AccountDtm } from "src/core/domain/dtms/account.dtm";
import { GamificationFeature } from "src/app/features/shared/gamification.feature";
import { RelationFeature } from "src/app/features/customer/relation.feature";
import { ReferralFeature } from "src/app/features/shared/referral.feature";
import { InteractionContext, NotificationPreferencesContext, ReminderContext, ReplyContext, UpdateRelationContext } from "src/app/context/relation.context";
import { ExchangeRequestContext, ExchangeResponseContext, ReciprocalExchangeContext, ReferralClaimContext, ReferralInviteContext, RefreshTokenContext, TouchBusinessCardContext } from "src/app/context/main.context";

@UseGuards(EntityTypeGuard)
@Controller('main')
export class MainController {
    constructor(
        private readonly feature : MainFeature,
        private readonly gamification : GamificationFeature,
        private readonly relations : RelationFeature,
        private readonly referral : ReferralFeature,
    ) {}

    private static send(res: Response, result: { code: string }) {
        const statusMap: Record<string, number> = { success: 200, bad_request: 400, unauthorized: 401, not_found: 404, conflict: 409, internal_error: 500 };
        return res.status(statusMap[result.code] ?? 500).json(result);
    }

    // ── Entretien des relations ──────────────────────────────────────────────
    // `:contactUserId` = identifiant utilisateur du titulaire de la carte reçue.

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Get('relations')
    async relationsList(@Req() req: Request, @Res() res: Response) {
        return MainController.send(res, await this.relations.list(AccountDtm.fromAccountDtm(req['user'])));
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Put('relations/:contactUserId')
    async relationUpdate(@Req() req: Request, @Param('contactUserId') contactUserId: string, @Body() context: UpdateRelationContext, @Res() res: Response) {
        return MainController.send(res, await this.relations.update(AccountDtm.fromAccountDtm(req['user']), contactUserId, context));
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Put('relations/:contactUserId/reminder')
    async relationReminder(@Req() req: Request, @Param('contactUserId') contactUserId: string, @Body() context: ReminderContext, @Res() res: Response) {
        return MainController.send(res, await this.relations.setReminder(AccountDtm.fromAccountDtm(req['user']), contactUserId, context));
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Post('relations/:contactUserId/interaction')
    async relationInteraction(@Req() req: Request, @Param('contactUserId') contactUserId: string, @Body() context: InteractionContext, @Res() res: Response) {
        return MainController.send(res, await this.relations.interaction(AccountDtm.fromAccountDtm(req['user']), contactUserId, context));
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Post('relations/:contactUserId/reply')
    async relationReply(@Req() req: Request, @Param('contactUserId') contactUserId: string, @Body() context: ReplyContext, @Res() res: Response) {
        return MainController.send(res, await this.relations.confirmReply(AccountDtm.fromAccountDtm(req['user']), contactUserId, context));
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Get('notification-preferences')
    async notificationPreferences(@Req() req: Request, @Res() res: Response) {
        return MainController.send(res, await this.relations.preferences(AccountDtm.fromAccountDtm(req['user'])));
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Put('notification-preferences')
    async updateNotificationPreferences(@Req() req: Request, @Body() context: NotificationPreferencesContext, @Res() res: Response) {
        return MainController.send(res, await this.relations.updatePreferences(AccountDtm.fromAccountDtm(req['user']), context));
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Get('user-notifications')
    async userNotifications(@Req() req: Request, @Res() res: Response) {
        const notifications = await this.feature.userNotifications(AccountDtm.fromAccountDtm(req['user']));
        const statusMap: Record<string, number> = {
            success: 200, internal_error: 500, not_found: 404, bad_request: 400, unauthorized: 401, conflict: 409,
        };
        const status = statusMap[notifications.code] ?? 500;
        return res.status(status).json(notifications);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Get('company-listing')
    async companyListing(@Req() req: Request, @Res() res: Response) {
        const companies = await this.feature.companyListing(AccountDtm.fromAccountDtm(req['user']));
        const statusMap: Record<string, number> = {
            success: 200, internal_error: 500, not_found: 404, bad_request: 400, unauthorized: 401, conflict: 409,
        };
        const status = statusMap[companies.code] ?? 500;
        return res.status(status).json(companies);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Delete('user-remove-notification')
    async deleteNotification(@Req() req: Request, @Query('id') context: string, @Res() res: Response) {
        const deleteNotification = await this.feature.deleteNotification(AccountDtm.fromAccountDtm(req['user']), context);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401, conflict: 409,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[deleteNotification.code] ?? 500;
        return res.status(status).json(deleteNotification);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Delete('user-remove-all-notifications')
    async deleteAllNotifications(@Req() req: Request, @Res() res: Response) {
        const deleted = await this.feature.deleteAllNotifications(AccountDtm.fromAccountDtm(req['user']));
        const statusMap: Record<string, number> = {
            success: 200, not_found: 404, bad_request: 400, unauthorized: 401, conflict: 409,
            internal_error: 500,
        };
        const status = statusMap[deleted.code] ?? 500;
        return res.status(status).json(deleted);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Put('user-readed-notification')
    async readedNotification(@Req() req: Request, @Query('id') context: string, @Res() res: Response) {
        const readedNotification = await this.feature.readedNotification(AccountDtm.fromAccountDtm(req['user']), context);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401, conflict: 409,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[readedNotification.code] ?? 500;
        return res.status(status).json(readedNotification);
    }



    @EntityType(['Customer' , 'Company', 'Manager'])
    @Post('exchange-request')
    async exchangeRequest(@Req() req: Request, @Body() context: ExchangeRequestContext, @Res() res: Response) {
        const exchangeRequest = await this.feature.exchangeRequest(context);
        const statusMap: Record<string, number> = {
            success: 200, not_found: 404, bad_request: 400,
            unauthorized: 401,
            conflict: 409,
            internal_error: 500,
        };
        const status = statusMap[exchangeRequest.code] ?? 500;
        return res.status(status).json(exchangeRequest);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Put('refresh-token')
    async refreshToken(@Req() req: Request, @Body() context: RefreshTokenContext, @Res() res: Response) {
        const refreshToken = await this.feature.refreshToken(AccountDtm.fromAccountDtm(req['user']), context);
        const statusMap: Record<string, number> = {
            success: 200, not_found: 404, bad_request: 400, conflict: 409,
            unauthorized: 401,
            internal_error: 500,
        };
        const status = statusMap[refreshToken.code] ?? 500;
        return res.status(status).json(refreshToken);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Put('response-exchange-request')
    async responseExchangeRequest(@Req() req: Request, @Body() context: ExchangeResponseContext, @Res() res: Response) {
        const responseExchangeRequest = await this.feature.responseExchangeRequest(AccountDtm.fromAccountDtm(req['user']), context);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, conflict: 409,
            unauthorized: 401,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[responseExchangeRequest.code] ?? 500;
        return res.status(status).json(responseExchangeRequest);
    }

    /** Gamification : niveau, badges, missions de la semaine et série. */
    @EntityType(['Customer' , 'Company', 'Manager'])
    @Get('progress')
    async progress(@Req() req: Request, @Res() res: Response) {
        const result = await this.gamification.progress(req['user'].id);
        const statusMap: Record<string, number> = {
            success: 200, not_found: 404, bad_request: 400, unauthorized: 401, conflict: 409,
            internal_error: 500,
        };
        return res.status(statusMap[result.code] ?? 500).json(result);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Post('reciprocal-exchange')
    async reciprocalExchange(@Req() req: Request, @Body() context: ReciprocalExchangeContext, @Res() res: Response) {
        const result = await this.feature.reciprocalExchange(AccountDtm.fromAccountDtm(req['user']), context);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, conflict: 409,
            unauthorized: 401,
            not_found: 404,
            internal_error: 500,
        };
        return res.status(statusMap[result.code] ?? 500).json(result);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Get('business-card-received')
    async businessCardReceived(@Req() req: Request, @Res() res: Response) {
        const businessCardReceived = await this.feature.businessCardReceived(AccountDtm.fromAccountDtm(req['user']));
        const statusMap: Record<string, number> = {
            success: 200, not_found: 404, bad_request: 400, conflict: 409,
            unauthorized: 401,
            internal_error: 500,
        };
        const status = statusMap[businessCardReceived.code] ?? 500;
        return res.status(status).json(businessCardReceived);
    }

    @EntityType(['Customer', 'Company', 'Manager'])
    @Post('touch-business-card')
    async touchBusinessCard(@Req() req: Request, @Body() context: TouchBusinessCardContext, @Res() res: Response) {
        const result = await this.feature.touchBusinessCard(AccountDtm.fromAccountDtm(req['user']), context);
        const statusMap: Record<string, number> = {
            success      : 200, bad_request: 400, unauthorized: 401, conflict: 409,
            not_found    : 404,
            internal_error: 500,
        };
        return res.status(statusMap[result.code] ?? 500).json(result);
    }

    /** Scan du QR code d'une entreprise : abonnement (idempotent). */
    @EntityType(['Customer'])
    @Put('company-subscribe/:company_id')
    async companySubscribe(@Req() req: Request, @Param('company_id') company_id : string, @Query('sig') sig: string, @Res() res: Response) {
        // QR signé par Maaleek : un identifiant d'entreprise seul ne suffit pas.
        if (!verifyCompanySignature(company_id, sig, companyQrSecret())) {
            return res.status(400).json(ApiResponseUtil.error(
                'QR code non reconnu',
                'Ce QR code n\'a pas été émis par Maaleek ou n\'est plus valide. Demandez à l\'entreprise son QR code à jour .',
                'bad_request',
            ));
        }
        const result = await this.feature.companySubscribe(AccountDtm.fromAccountDtm(req['user']), company_id);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, conflict: 409,
            unauthorized: 401,
            not_found: 404,
            internal_error: 500,
        };
        return res.status(statusMap[result.code] ?? 500).json(result);
    }

    @EntityType(['Customer'])
    @Put('company-toggle-subscription/:company_id')
    async companyToggleSubscription(@Req() req: Request,  @Param('company_id') company_id : string, @Res() res: Response) {
        const companyToggleSubscription = await this.feature.companyToggleSubscription(AccountDtm.fromAccountDtm(req['user']), company_id);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, conflict: 409,
            unauthorized: 401,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[companyToggleSubscription.code] ?? 500;
        return res.status(status).json(companyToggleSubscription);
    }

    // ── Parrainage & partage par lien ────────────────────────────────────────

    private reply(res: Response, result: { code: string }) {
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401, not_found: 404, conflict: 409, internal_error: 500,
        };
        return res.status(statusMap[result.code] ?? 500).json(result);
    }

    @EntityType(['Customer'])
    @Get('referral')
    async referralOverview(@Req() req: Request, @Res() res: Response) {
        return this.reply(res, await this.referral.overview(AccountDtm.fromAccountDtm(req['user'])));
    }

    @EntityType(['Customer'])
    @Post('referral/invite')
    async referralInvite(@Req() req: Request, @Body() context: ReferralInviteContext, @Res() res: Response) {
        return this.reply(res, await this.referral.invite(AccountDtm.fromAccountDtm(req['user']), context));
    }

    @EntityType(['Customer'])
    @Post('referral/claim')
    async referralClaim(@Req() req: Request, @Body() context: ReferralClaimContext, @Res() res: Response) {
        return this.reply(res, await this.referral.claim(AccountDtm.fromAccountDtm(req['user']), context.code));
    }

    // ── Demandes de carte envoyées (en attente) ──────────────────────────────

    @EntityType(['Customer'])
    @Get('exchange-requests/sent')
    async sentRequests(@Req() req: Request, @Res() res: Response) {
        return this.reply(res, await this.referral.sentRequests(AccountDtm.fromAccountDtm(req['user'])));
    }

    @EntityType(['Customer'])
    @Delete('exchange-requests/:id')
    async cancelRequest(@Req() req: Request, @Param('id') id: string, @Res() res: Response) {
        return this.reply(res, await this.referral.cancelRequest(AccountDtm.fromAccountDtm(req['user']), id));
    }
}
