import { Controller,  Res, UseGuards, Req, Body, Put, Get, UseInterceptors, UploadedFile } from "@nestjs/common";
import { UpdateBusinessCardContext, UpdateCustomerContext, UpdatePasswordContext } from "src/app/context/setting.context";
import { Response } from "express";
import { SettingFeature } from "src/app/features/customer/setting.feature";
import { EntityType } from "src/core/decorators/entity_type.decorator";
import { AccountDtm } from "src/core/domain/dtms/account.dtm";
import { EntityTypeGuard } from "src/core/guards/entity_type.guard";
import { FileInterceptor } from "@nestjs/platform-express";
import { editFileName, imageFileFilter } from "src/validators/file.validator";
import { diskStorage } from "multer";

@UseGuards(EntityTypeGuard)
@Controller('user')
export class UserController {

    constructor(
        private readonly feature : SettingFeature,
    ) {}


    @EntityType(['Customer' , 'Company', 'Manager'])
    @Put('update-password')
    async updatePassword(@Req() req: Request, @Body() context: UpdatePasswordContext, @Res() res: Response) {
        const update = await this.feature.updatePassword(AccountDtm.fromAccountDtm(req['user']), context);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401,
            not_found: 404,
            conflict: 409,
            internal_error: 500,
        };
        const status = statusMap[update.code] ?? 500;
        return res.status(status).json(update);
    }

    @UseInterceptors(
        FileInterceptor('avatar', {
            storage: diskStorage({
                filename: editFileName,
            }),
            fileFilter: imageFileFilter,
        }),
    )
    @EntityType(['Customer' , 'Company', 'Manager'])
    @Put('update-info')
    async updateCustomer(@Req() req: Request, @Body() context: UpdateCustomerContext, @UploadedFile() avatar: Express.Multer.File, @Res() res: Response) {
        const update = await this.feature.updateCustomerInfo(AccountDtm.fromAccountDtm(req['user']), context, avatar);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401,
            not_found: 404,
            conflict: 409,
            internal_error: 500,
        };
        const status = statusMap[update.code] ?? 500;
        return res.status(status).json(update);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Put('update-business-card')
    async updateBusinessCard(@Req() req: Request, @Body() context: UpdateBusinessCardContext, @Res() res: Response) {
        const update = await this.feature.updateBusinessCardInfo(AccountDtm.fromAccountDtm(req['user']), context);
        const statusMap: Record<string, number> = {
            success: 200, bad_request: 400, unauthorized: 401,
            not_found: 404,
            conflict: 409,
            internal_error: 500,
        };
        const status = statusMap[update.code] ?? 500;
        return res.status(status).json(update);
    }

    @EntityType(['Customer' , 'Company', 'Manager'])
    @Get('business-card')
    async userBusinessCard(@Req() req: Request, @Res() res: Response) {
        const businessCardReceived = await this.feature.userBusinessCard(AccountDtm.fromAccountDtm(req['user']));
        const statusMap: Record<string, number> = {
            success: 200, not_found: 404, bad_request: 400, conflict: 409,
            unauthorized: 401,
            internal_error: 500,
        };
        const status = statusMap[businessCardReceived.code] ?? 500;
        return res.status(status).json(businessCardReceived);
    }
}