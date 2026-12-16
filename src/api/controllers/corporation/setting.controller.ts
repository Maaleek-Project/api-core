import { UseGuards, Controller, Get, Req, Res, Body, Put, UploadedFile, UseInterceptors, Post, Delete } from "@nestjs/common";
import { SettingFeature } from "src/app/features/manager/setting.feature";
import { EntityTypeGuard } from "src/core/guards/entity_type.guard";
import { Response } from "express";
import { EntityType } from "src/core/decorators/entity_type.decorator";
import { UpdateCompanyAuthPasswordContext, UpdateCompanyBasicInfoContext, UpdateCompanyBusinessCardContext, UpdateManagerInfoContext, UpdateCardDesignContext } from "src/app/context/company.context";
import { FileInterceptor } from "@nestjs/platform-express";
import { editFileName, imageFileFilter } from "src/validators/file.validator";
import { diskStorage } from "multer";
import { CompanyQrService } from "src/core/services/company_qr.service";
import { CompanyRepo } from "src/app/repo/company_repo";
import { ApiResponseUtil } from "src/app/utils/api-response.util";

@UseGuards(EntityTypeGuard)
@Controller('configuration')
export class SettingController {
    
    constructor(
        private readonly feature : SettingFeature,
        private readonly companyQr : CompanyQrService,
        private readonly companyRepo : CompanyRepo,
    ) {}

    /** QR code d'abonnement : lien signé + logo de l'entreprise (SVG). */
    @EntityType(['Company'])
    @Get('qr-code')
    async qrCode(@Req() req: Request, @Res() res: Response) {
        const company = await this.companyRepo.findByAccount(req['user'].id);
        if (company == null) return res.status(404).json(ApiResponseUtil.error('', 'Company not found .', 'not_found'));
        try {
            const qr = await this.companyQr.svg({ id: company.id, name: company.name, logo: company.logo });
            return res.status(200).json(ApiResponseUtil.ok(qr, '', 'QR code .'));
        } catch (e) {
            return res.status(500).json(ApiResponseUtil.error('Erreur interne', 'Impossible de générer le QR code .', 'internal_error'));
        }
    }

    @EntityType(['Company'])
    @Get('company-info')
    async companyInfo(@Req() req: Request, @Res() res: Response) {
        const account = req['user'] 
        const listing = await this.feature.companyInfo(account);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, conflict: 409,
            unauthorized: 401,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[listing.code] ?? 500;
        return res.status(status).json(listing);
    }   

    @EntityType(['Company'])
    @Put('update-business-card-config') 
    async updateCompanyBusinessCardConfig(@Body() context : UpdateCompanyBusinessCardContext, @Req() req: Request, @Res() res: Response) {
        const account = req['user'] 
        const listing = await this.feature.updateCompanyConfig(account, context);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401, conflict: 409,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[listing.code] ?? 500;
        return res.status(status).json(listing);
    }

    @EntityType(['Company'])
    @Put('update-card-design')
    async updateCardDesign(@Body() context : UpdateCardDesignContext, @Req() req: Request, @Res() res: Response) {
        const account = req['user']
        const result = await this.feature.updateCardDesign(account, context);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401, conflict: 409,
            not_found: 404,
            internal_error: 500,
        };
        return res.status(statusMap[result.code] ?? 500).json(result);
    }

     @UseInterceptors(
            FileInterceptor('cover', {
                storage: diskStorage({
                    filename: editFileName,
                }),
                fileFilter: imageFileFilter,
            }),
        )
    @EntityType(['Company'])
    @Put('update-logo')
    async updateCompanyLogo(@Req() req: Request, @Res() res: Response, @UploadedFile() cover: Express.Multer.File) {
        const account = req['user'] 
        const logo = await this.feature.updateCompanyLogo(account, cover);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401, conflict: 409,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[logo.code] ?? 500;
        return res.status(status).json(logo);
    }

    @UseInterceptors(
        FileInterceptor('cover', {
            storage: diskStorage({ filename: editFileName }),
            fileFilter: imageFileFilter,
        }),
    )
    @EntityType(['Company'])
    @Put('update-back-logo')
    async updateCompanyBackLogo(@Req() req: Request, @Res() res: Response, @UploadedFile() cover: Express.Multer.File) {
        const result = await this.feature.updateCompanyBackLogo(req['user'], cover);
        return res.status(SettingController.status(result.code)).json(result);
    }

    @EntityType(['Company'])
    @Delete('back-logo')
    async removeCompanyBackLogo(@Req() req: Request, @Res() res: Response) {
        const result = await this.feature.removeCompanyBackLogo(req['user']);
        return res.status(SettingController.status(result.code)).json(result);
    }

    private static status(code: string): number {
        const map: Record<string, number> = { success: 200, bad_request: 400, unauthorized: 401, not_found: 404, conflict: 409 };
        return map[code] ?? 500;
    }

    @EntityType(['Company'])
    @Put('update-manager-info')
    async updateManagerInfo(@Body() context : UpdateManagerInfoContext, @Req() req: Request, @Res() res: Response) {
        const account = req['user'] 
        const listing = await this.feature.updateManagerInfo(account, context);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401, conflict: 409,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[listing.code] ?? 500;
        return res.status(status).json(listing);
    }

    @EntityType(['Company'])
    @Put('update-company-basic-info')
    async updateCompanyBasicInfo(@Req() req: Request, @Res() res: Response, @Body() context : UpdateCompanyBasicInfoContext)  {
        const account = req['user'] 
        const listing = await this.feature.updateCompanyBasicInfo(account, context);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401, conflict: 409,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[listing.code] ?? 500;
        return res.status(status).json(listing);
    }

    @EntityType(['Company'])
    @Put('update-company-auth-password')
    async updateCompanyAuthPassword(@Req() req: Request, @Res() res: Response, @Body() context : UpdateCompanyAuthPasswordContext) {
        const account = req['user'] 
        const listing = await this.feature.updateCompanyAuthPassword(account, context);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401,
            not_found: 404,
            conflict: 409,
            internal_error: 500,
        };
        const status = statusMap[listing.code] ?? 500;
        return res.status(status).json(listing);
    }
}