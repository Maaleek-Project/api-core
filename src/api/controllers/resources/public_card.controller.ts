import { Controller, Get, Param, Req, Res } from "@nestjs/common";
import { Request, Response } from "express";
import { PrismaService } from "src/prisma.service";
import { DEFAULT_MEDIA_BASE_URL, RateWindow, SHARE_CODE_PATTERN, toPublicCard } from "src/core/domain/card/public_card";

/** 30 consultations par adresse IP et par 10 minutes. */
const limiter = new RateWindow(30, 10 * 60 * 1000);

/**
 * Carte de visite publique (sans authentification), affichée par le site
 * sur la page du lien de partage https://maaleek.com/r/CODE.
 */
@Controller('public')
export class PublicCardController {

    constructor(private readonly prisma: PrismaService) {}

    @Get('card/:code')
    async card(@Param('code') raw: string, @Req() req: Request, @Res() res: Response) {
        const reply = (status: number, code: string, message: string, content: unknown = null) =>
            res.status(status).json({ success: status === 200, code, title: '', message, content });

        const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
        if (!limiter.allow(forwarded || req.ip || 'unknown')) {
            return reply(429, 'too_many_requests', 'Trop de demandes, réessayez dans quelques minutes .');
        }

        const code = String(raw ?? '').trim().toUpperCase();
        if (!SHARE_CODE_PATTERN.test(code)) return reply(404, 'not_found', 'Carte introuvable .');

        try {
            const account = await this.prisma.account.findUnique({
                where: { referral_code: code },
                select: {
                    locked: true,
                    country: { select: { code: true } },
                    user: {
                        select: {
                            civility: true, name: true, surname: true,
                            businessCard: {
                                take: 1,
                                select: {
                                    job: true, number: true, secondary_number: true, email: true, social_networks: true,
                                    company: {
                                        select: {
                                            name: true, slogan: true, address: true, logo: true, back_logo: true,
                                            website: true, linkedin: true, locked: true, card_design: true,
                                            front_background_color: true, front_text_color: true, back_background_color: true,
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            });

            const card = account?.user?.businessCard?.[0];
            if (!account || account.locked || !card) return reply(404, 'not_found', 'Carte introuvable .');

            res.setHeader('Cache-Control', 'public, max-age=60');
            return reply(200, 'success', 'Carte de visite .', toPublicCard({
                code,
                civility: account.user.civility,
                name: account.user.name,
                surname: account.user.surname,
                job: card.job,
                number: card.number,
                secondary_number: card.secondary_number,
                email: card.email,
                social_networks: card.social_networks,
                country_code: account.country?.code,
                company: card.company,
            }, process.env.MEDIA_BASE_URL || DEFAULT_MEDIA_BASE_URL));
        } catch (e) {
            return reply(500, 'internal_error', 'Carte indisponible pour le moment .');
        }
    }
}
