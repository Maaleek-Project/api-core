import { Controller, Post, Res, UseGuards, Req, Body, Get, Param, Put, Query, Delete } from "@nestjs/common";
import { EntityType } from "src/core/decorators/entity_type.decorator";
import { EntityTypeGuard } from "src/core/guards/entity_type.guard";
import { Response } from "express";
import { CreateCompanyContext, DeleteCompanyAdminContext, UpdateCompanyAdminContext } from "src/app/context/company.context";
import { CompanyFeature } from "src/app/features/administrator/user/company.feature";

@UseGuards(EntityTypeGuard)
@Controller('company')
export class CompanyController {

    constructor(
        private readonly companyFeature : CompanyFeature,
    ) {}

    @EntityType(['Manager'])
    @Get('listing')
    async listing(@Req() req: Request, @Res() res: Response) {
        const listing = await this.companyFeature.listing();
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401, conflict: 409,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[listing.code] ?? 500;
        return res.status(status).json(listing);
    }


    /** Le gérant (contact) est-il déjà inscrit sur Maaleek ? */
    @EntityType(['Manager'])
    @Get('manager-lookup')
    async managerLookup(@Query('country_id') country_id: string, @Query('number') number: string, @Res() res: Response) {
        const result = await this.companyFeature.lookupManager(country_id, number);
        const statusMap: Record<string, number> = { success: 200, not_found: 404, unauthorized: 401, conflict: 409, bad_request: 400, internal_error: 500 };
        return res.status(statusMap[result.code] ?? 500).json(result);
    }

    @EntityType(['Manager'])
    @Post('created')
    async createCompany(@Body() context : CreateCompanyContext, @Req() req: Request, @Res() res: Response) {
        const create = await this.companyFeature.createCompany(context);
        const statusMap: Record<string, number> = {
            success: 200, unauthorized: 401,
            bad_request: 400,
            not_found: 404,
            conflict: 409,
            internal_error: 500,
        };
        const status = statusMap[create.code] ?? 500;
        return res.status(status).json(create);
    }

    private send(res: Response, result: { code: string }) {
        const status: Record<string, number> = { success: 200, bad_request: 400, unauthorized: 401, not_found: 404, conflict: 409, internal_error: 500 };
        return res.status(status[result.code] ?? 500).json(result);
    }

    @EntityType(['Manager'])
    @Put(':company_id/admin')
    async updateCompany(@Param('company_id') company_id: string, @Body() context: UpdateCompanyAdminContext, @Req() req: Request, @Res() res: Response) {
        return this.send(res, await this.companyFeature.updateCompany(company_id, context, req['user'].id));
    }

    @EntityType(['Manager'])
    @Delete(':company_id/admin')
    async deleteCompany(@Param('company_id') company_id: string, @Body() context: DeleteCompanyAdminContext, @Req() req: Request, @Res() res: Response) {
        return this.send(res, await this.companyFeature.deleteCompany(company_id, req['user'].id, context.confirm_name));
    }

    @EntityType(['Manager'])
    @Put('toogle-lock/:company_id')
    async toogleLock(@Param('company_id') company_id: string, @Req() req: Request, @Res() res: Response) {
        const create = await this.companyFeature.toogleLock(company_id);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401,
            not_found: 404,
            conflict: 409,
            internal_error: 500,
        };
        const status = statusMap[create.code] ?? 500;
        return res.status(status).json(create);
    }


}