import { Controller,  Res, UseGuards, Req, Body, Post, Get, Put, Delete, Param, Query } from "@nestjs/common";
import { MainFeature } from "src/app/features/customer/main.feature";
import { EntityType } from "src/core/decorators/entity_type.decorator";
import { EntityTypeGuard } from "src/core/guards/entity_type.guard";
import { Response } from "express";
import { AccountDtm } from "src/core/domain/dtms/account.dtm";
import { ExchangeRequestContext, ExchangeResponseContext, ReciprocalExchangeContext, RefreshTokenContext, TouchBusinessCardContext } from "src/app/context/main.context";

@UseGuards(EntityTypeGuard)
@Controller('main')
export class MainController {
    constructor(
        private readonly feature : MainFeature,
    ) {}

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Get('user-notifications')
    async userNotifications(@Req() req: Request, @Res() res: Response) {
        const notifications = await this.feature.userNotifications(AccountDtm.fromAccountDtm(req['user']));
        const statusMap: Record<string, number> = {
            success: 200,
        };
        const status = statusMap[notifications.code] ;
        return res.status(status).json(notifications);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Get('company-listing')
    async companyListing(@Req() req: Request, @Res() res: Response) {
        const companies = await this.feature.companyListing(AccountDtm.fromAccountDtm(req['user']));
        const statusMap: Record<string, number> = {
            success: 200,
        };
        const status = statusMap[companies.code] ;
        return res.status(status).json(companies);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Delete('user-remove-notification')
    async deleteNotification(@Req() req: Request, @Query('id') context: string, @Res() res: Response) {
        const deleteNotification = await this.feature.deleteNotification(AccountDtm.fromAccountDtm(req['user']), context);
        const statusMap: Record<string, number> = {
            success: 200,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[deleteNotification.code] ;
        return res.status(status).json(deleteNotification);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Delete('user-remove-all-notifications')
    async deleteAllNotifications(@Req() req: Request, @Res() res: Response) {
        const deleted = await this.feature.deleteAllNotifications(AccountDtm.fromAccountDtm(req['user']));
        const statusMap: Record<string, number> = {
            success: 200,
            internal_error: 500,
        };
        const status = statusMap[deleted.code] ;
        return res.status(status).json(deleted);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Put('user-readed-notification')
    async readedNotification(@Req() req: Request, @Query('id') context: string, @Res() res: Response) {
        const readedNotification = await this.feature.readedNotification(AccountDtm.fromAccountDtm(req['user']), context);
        const statusMap: Record<string, number> = {
            success: 200,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[readedNotification.code] ;
        return res.status(status).json(readedNotification);
    }



    @EntityType(['Customer' , 'Company', 'Manager'])
    @Post('exchange-request')
    async exchangeRequest(@Req() req: Request, @Body() context: ExchangeRequestContext, @Res() res: Response) {
        const exchangeRequest = await this.feature.exchangeRequest(context);
        const statusMap: Record<string, number> = {
            success: 200,
            unauthorized: 401,
            conflict: 409,
            internal_error: 500,
        };
        const status = statusMap[exchangeRequest.code] ;
        return res.status(status).json(exchangeRequest);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Put('refresh-token')
    async refreshToken(@Req() req: Request, @Body() context: RefreshTokenContext, @Res() res: Response) {
        const refreshToken = await this.feature.refreshToken(AccountDtm.fromAccountDtm(req['user']), context);
        const statusMap: Record<string, number> = {
            success: 200,
            unauthorized: 401,
            internal_error: 500,
        };
        const status = statusMap[refreshToken.code] ;
        return res.status(status).json(refreshToken);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Put('response-exchange-request')
    async responseExchangeRequest(@Req() req: Request, @Body() context: ExchangeResponseContext, @Res() res: Response) {
        const responseExchangeRequest = await this.feature.responseExchangeRequest(AccountDtm.fromAccountDtm(req['user']), context);
        const statusMap: Record<string, number> = {
            success: 200,
            unauthorized: 401,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[responseExchangeRequest.code] ;
        return res.status(status).json(responseExchangeRequest);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Post('reciprocal-exchange')
    async reciprocalExchange(@Req() req: Request, @Body() context: ReciprocalExchangeContext, @Res() res: Response) {
        const result = await this.feature.reciprocalExchange(AccountDtm.fromAccountDtm(req['user']), context);
        const statusMap: Record<string, number> = {
            success: 200,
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
            success: 200,
            unauthorized: 401,
            internal_error: 500,
        };
        const status = statusMap[businessCardReceived.code] ;
        return res.status(status).json(businessCardReceived);
    }

    @EntityType(['Customer', 'Company', 'Manager'])
    @Post('touch-business-card')
    async touchBusinessCard(@Req() req: Request, @Body() context: TouchBusinessCardContext, @Res() res: Response) {
        const result = await this.feature.touchBusinessCard(AccountDtm.fromAccountDtm(req['user']), context);
        const statusMap: Record<string, number> = {
            success      : 200,
            not_found    : 404,
            internal_error: 500,
        };
        return res.status(statusMap[result.code] || 500).json(result);
    }

    @EntityType(['Customer'])
    @Put('company-toggle-subscription/:company_id')
    async companyToggleSubscription(@Req() req: Request,  @Param('company_id') company_id : string, @Res() res: Response) {
        const companyToggleSubscription = await this.feature.companyToggleSubscription(AccountDtm.fromAccountDtm(req['user']), company_id);
        const statusMap: Record<string, number> = {
            success: 200,
            unauthorized: 401,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[companyToggleSubscription.code] ;
        return res.status(status).json(companyToggleSubscription);
    }
}