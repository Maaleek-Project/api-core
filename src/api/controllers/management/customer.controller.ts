import { Body, Controller, Delete, Post, Req, Res, Get, UseGuards, Put, Param } from "@nestjs/common";
import { Response } from "express";
import { EntityType } from "src/core/decorators/entity_type.decorator";
import { EntityTypeGuard } from "src/core/guards/entity_type.guard";
import { CreateCustomerContext, ResetCustomerPasswordContext, UpdateCustomerAccountContext } from "src/app/context/customer.context";
import { CustomerAccountFeature } from "src/app/features/administrator/user/customer_account.feature";
import { CustomerFeature } from "src/app/features/administrator/user/customer.feature";

@UseGuards(EntityTypeGuard)
@Controller('customer')
export class CustomerController {

    constructor(
        private readonly feature: CustomerFeature,
        private readonly accountFeature: CustomerAccountFeature,
    ) {}

    private send(res: Response, result: { code: string }) {
        const status: Record<string, number> = { success: 200, bad_request: 400, unauthorized: 401, not_found: 404, conflict: 409, internal_error: 500 };
        return res.status(status[result.code] ?? 500).json(result);
    }

    // ── Accès de l'administration au compte d'un client ──

    @EntityType(['Manager'])
    @Get(':id/account')
    async account(@Param('id') id: string, @Res() res: Response) {
        return this.send(res, await this.accountFeature.detail(id));
    }

    @EntityType(['Manager'])
    @Put(':id/account')
    async updateAccount(@Param('id') id: string, @Body() context: UpdateCustomerAccountContext, @Req() req: Request, @Res() res: Response) {
        return this.send(res, await this.accountFeature.update(id, context, req['user'].id));
    }

    @EntityType(['Manager'])
    @Post(':id/reset-password')
    async resetPassword(@Param('id') id: string, @Body() context: ResetCustomerPasswordContext, @Req() req: Request, @Res() res: Response) {
        return this.send(res, await this.accountFeature.resetPassword(id, req['user'].id, context.notify !== false));
    }


    


    @EntityType(['Manager'])
    @Get('listing')
    async listing(@Req() req: Request, @Res() res: Response) {
        const listing = await this.feature.listing();
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401, conflict: 409,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[listing.code] ?? 500;
        return res.status(status).json(listing);
    }

    @EntityType(['Manager'])
    @Post('created')
    async createCustomer(@Body() context: CreateCustomerContext, @Req() req: Request, @Res() res: Response) {
        const create = await this.feature.createCustomer(context);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401,
            not_found: 404,
            conflict: 409,
            internal_error: 500,
        };
        const status = statusMap[create.code] ?? 500;
        return res.status(status).json(create);
    }


    @EntityType(['Manager'])
    @Put('toogle-locked/:id')
    async toogleLocked(@Req() req: Request, @Res() res: Response, @Param('id') id : string){
        const locked = await this.feature.toggleLockedCustomer(id)
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401, conflict: 409,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[locked.code] ?? 500;
        return res.status(status).json(locked);
    }

}