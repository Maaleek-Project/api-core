import { Body, Controller, Delete, Post, Req, Res, Get, UseGuards, Put, Param } from "@nestjs/common";
import { Response } from "express";
import { EntityType } from "src/core/decorators/entity_type.decorator";
import { EntityTypeGuard } from "src/core/guards/entity_type.guard";
import { CreateCustomerContext } from "src/app/context/customer.context";
import { CustomerFeature } from "src/app/features/administrator/user/customer.feature";

@UseGuards(EntityTypeGuard)
@Controller('customer')
export class CustomerController {

    constructor(
        private readonly feature: CustomerFeature,
    ) {}


    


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