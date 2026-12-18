import { Body, Controller, Delete, Post, Req, Res } from "@nestjs/common";
import { ForgotPasswordContext, InitiatedContext, ResetPasswordContext, SignInContext, SignInWebContext, VerifyWebTwoFactorContext, SignUpContext, ValidateCodeContext, WebForgotPasswordContext } from "src/app/context/authentification.context";
import { Response } from "express";
import { AccountDtm } from "src/core/domain/dtms/account.dtm";
import { AuthentificationFeature } from "src/app/features/shared/authentification.feature";

@Controller('auth')
export class AuthentificationController {

    constructor(
        private readonly feature: AuthentificationFeature,
    ) {}

    @Post('sign-up')
    async signUp(@Req() req: Request, @Body() context: SignUpContext, @Res() res: Response) {
        const signUp = await this.feature.signUp(context);
        const statusMap: Record<string, number> = {
            success: 200,
            bad_request: 400,
            unauthorized: 401,
            not_found: 404,
            internal_error: 500,
            conflict : 409,
        };
        const status = statusMap[signUp.code] ?? 500;
        return res.status(status).json(signUp);
    }

    @Post('initiated')
    async initiated(@Req() req: Request, @Body() context: InitiatedContext, @Res() res: Response) {
        const initiated = await this.feature.initiated(context);
        const statusMap: Record<string, number> = {
            success: 200,
            bad_request: 400,
            unauthorized: 401,
            conflict: 409,
            not_found: 404,
            internal_error: 500,
        };
        const status = statusMap[initiated.code] ?? 500;
        return res.status(status).json(initiated);
    }

    @Post('forgot-password')
    async forgotPassword(@Body() context: ForgotPasswordContext, @Res() res: Response) {
        const result = await this.feature.forgotPassword(context);
        const statusMap: Record<string, number> = {
            success: 200,
            bad_request: 400,
            unauthorized: 401,
            not_found: 404,
            conflict: 409,
            internal_error: 500,
        };
        return res.status(statusMap[result.code] ?? 500).json(result);
    }

    @Post('reset-password')
    async resetPassword(@Body() context: ResetPasswordContext, @Res() res: Response) {
        const result = await this.feature.resetPassword(context);
        const statusMap: Record<string, number> = {
            success: 200,
            bad_request: 400,
            unauthorized: 401,
            not_found: 404,
            conflict: 409,
            internal_error: 500,
        };
        return res.status(statusMap[result.code] ?? 500).json(result);
    }

    @Post('validate-code')
    async validateCode(@Req() req: Request, @Body() context: ValidateCodeContext, @Res() res: Response) {
        const validation = await this.feature.validateCode(context);
        const statusMap: Record<string, number> = {
            success: 200,
            bad_request: 400,
            unauthorized: 401,
            not_found: 404,
            internal_error : 500,
            conflict: 409,
        };
        const status = statusMap[validation.code] ?? 500;
        return res.status(status).json(validation);
    }

    @Post('sign-in')
    async signIn(@Req() req: Request, @Body() context: SignInContext, @Res() res: Response) {
        const signIn = await this.feature.signIn(context);
        const statusMap: Record<string, number> = {
            success: 200,
            bad_request: 400,
            unauthorized: 401,
            not_found: 404,
            internal_error: 500,
            conflict : 409,
        };
        const status = statusMap[signIn.code] ?? 500;
        return res.status(status).json(signIn);
    }

    @Post('in-web-verify')
    async webTwoFactor(@Body() context: VerifyWebTwoFactorContext, @Res() res: Response) {
        const result = await this.feature.verifyWebTwoFactor(context);
        const statusMap: Record<string, number> = { success: 200, not_found: 404, bad_request: 400, unauthorized: 401, conflict: 409, internal_error: 500 };
        return res.status(statusMap[result.code] ?? 500).json(result);
    }

    @Post('in-web')
    async WebAuth(@Req() req: Request, @Body() context: SignInWebContext, @Res() res: Response) {
        const signIn = await this.feature.signInWeb(context);
        const statusMap: Record<string, number> = {
            success: 200,
            bad_request: 400,
            unauthorized: 401,
            not_found: 404,
            internal_error: 500,
            conflict : 409,
        };
        const status = statusMap[signIn.code] ?? 500;
        return res.status(status).json(signIn);
    }

    @Post('sign-in-business-entity')
    async signBusinessEntity(@Req() req: Request, @Body() context: SignInWebContext, @Res() res: Response) {
        const signIn = await this.feature.signBusinessEntity(context);
        const statusMap: Record<string, number> = {
            success: 200,
            bad_request: 400,
            unauthorized: 401,
            not_found: 404,
            internal_error: 500,
            conflict : 409,
        };
        const status = statusMap[signIn.code] ?? 500;
        return res.status(status).json(signIn);
    }

    @Delete('sign-out')
    async signOut(@Req() req: Request, @Res() res: Response) {
        const signOut = await this.feature.signOut(AccountDtm.fromAccountDtm(req['user']));
        const statusMap: Record<string, number> = {
            success: 200, internal_error: 500,
            bad_request: 400,
            conflict: 409,
            not_found: 404,
            unauthorized: 401
        };
        const status = statusMap[signOut.code] ?? 500;
        return res.status(status).json(signOut);
    }


    /** Espace business : nouveau mot de passe envoyé par SMS au gérant. */
    @Post('business/forgot-password')
    async businessForgotPassword(@Body() context: WebForgotPasswordContext, @Res() res: Response) {
        const result = await this.feature.businessForgotPassword(context.email);
        return res.status(AuthentificationController.status(result.code)).json(result);
    }

    /** Console : nouveau mot de passe envoyé par SMS à l'administrateur. */
    @Post('console/forgot-password')
    async consoleForgotPassword(@Body() context: WebForgotPasswordContext, @Res() res: Response) {
        const result = await this.feature.consoleForgotPassword(context.email);
        return res.status(AuthentificationController.status(result.code)).json(result);
    }

    private static status(code: string): number {
        const map: Record<string, number> = { success: 200, bad_request: 400, unauthorized: 401, not_found: 404, conflict: 409 };
        return map[code] ?? 500;
    }
}
