import { Injectable, NestMiddleware } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { Request, Response } from "express";
import { AuthentificationService } from "src/core/services/authenfication.service";
import { PrismaService } from "src/prisma.service";
import { TOKEN_TYPE } from "src/core/domain/models/token.model";
import { langOf } from "src/core/i18n/translate";

@Injectable()
export class AuthMiddleware implements NestMiddleware {

    private prisma : PrismaService;
    private authentificationService : AuthentificationService;

    constructor(
        private readonly moduleRef: ModuleRef,
    ) {}

    async use(req: Request, res: Response, next: () => void) {

        if (!this.prisma) {
            this.prisma = await this.moduleRef.resolve(PrismaService, undefined, { strict: false });
        }

        if (!this.authentificationService) {
            this.authentificationService = await this.moduleRef.resolve(AuthentificationService, undefined, { strict: false });
        }

        const token = req.headers['authorization'];
        if (!token || !token.startsWith('Bearer ')) {
            return res.status(401).json({
                message: 'You must be authenticated to access this resource.',
                code : 'unauthorized',
                success : false,
                content : null
            });
        }
        const key = token.split(' ')[1];

        try{
            const isValid = await this.authentificationService.validateToken(key);

            if(!isValid)
            {
                return res.status(401).json({
                    message: 'You must be authenticated to access this resource .',
                    code : 'unauthorized',
                    success : false,
                    content : null
                });
            }
        }catch(e){
            return res.status(401).json({
                message: 'Session expired .',
                code : 'unauthorized',
                success : false,
                content : null
            });
        }

        const model = await this.prisma.token.findUnique({
            where: { token: key }
        });

        if(model != null && (model.type === TOKEN_TYPE.app || model.type === TOKEN_TYPE.business))
        {
            const account = await this.prisma.account.findUnique({
                where : {
                    id : model.account_id
                },
                include : {
                    user: {
                            include: {
                                businessCard : {
                                    include: {
                                        offer : true
                                    }
                                }
                            }
                        },
                    country : true,
                    entity : true
                }
            });

            // Session de l'espace entreprise : le gérant peut être un utilisateur Maaleek
            // ordinaire (Customer) ; pour cette session, il agit avec les droits « Company ».
            if (account && model.type === TOKEN_TYPE.business && account.entity.code !== 'Company') {
                const companyEntity = await this.prisma.entity.findUnique({ where: { code: 'Company' } });
                if (companyEntity) account.entity = companyEntity;
            }

            // Langue de l'application : mémorisée pour traduire les notifications push.
            const header = req.headers['accept-language'];
            if (account && header && model.type === TOKEN_TYPE.app) {
                const lang = langOf(header);
                if ((account as any).language !== lang) {
                    this.prisma.account.update({ where: { id: account.id }, data: { language: lang } }).catch(() => null);
                }
            }

            req['user'] = account;

            return next();
        }

        return res.status(401).json({
                message: 'You must be authenticated to access this resource.',
                code : 'unauthorized',
                success : false,
                content : null
        });
        
       
        
    }
}