import { Injectable } from "@nestjs/common";
import { AdvertisingModel } from "src/core/domain/models/advertising.model";
import { IAdvertisingRepo } from "src/core/interfaces/i_advertising_repo";
import { PrismaService } from "src/prisma.service";

const ADVERTISING_INCLUDE = {
    company: {
        include: {
            account: {
                include: {
                    user: {
                        include: {
                            businessCard: {
                                include: { offer: true }
                            }
                        }
                    },
                    country: true,
                    entity: true
                }
            },
            advertising: true,
            worker: true,
            subscribers: true
        }
    }
} as const;

@Injectable()
export class AdvertisingRepo implements IAdvertisingRepo {

    constructor(
        private readonly prisma: PrismaService,
    ) {}

    async findById(id: string): Promise<AdvertisingModel | null> {
        const advertising = await this.prisma.advertising.findUnique({
            where: { id },
            include: ADVERTISING_INCLUDE
        });
        return advertising ? this.toAdvertising(advertising) : null;
    }

    async findByCompanyId(company_id: string): Promise<AdvertisingModel[]> {
        const advertisings = await this.prisma.advertising.findMany({
            where: { company_id },
            include: ADVERTISING_INCLUDE
        });
        return advertisings.map(a => this.toAdvertising(a));
    }

    async findAll(): Promise<AdvertisingModel[]> {
        const advertisings = await this.prisma.advertising.findMany({
            // Seules les stories encore dans leur fenêtre de 24 h sont diffusées :
            // elles disparaissent à l'heure exacte, sans attendre la tâche planifiée.
            where: { is_deleted: false, is_active: true, moderation: 'approved', expires_at: { gt: new Date() } },
            include: ADVERTISING_INCLUDE,
            orderBy: { created_at: 'desc' },
        });
        return advertisings.map(a => this.toAdvertising(a));
    }

    async save(advertising: AdvertisingModel): Promise<AdvertisingModel> {
        const saved = await this.prisma.advertising.upsert({
            where: { id: advertising.id },
            update: this.toDatabase(advertising),
            create: this.toDatabase(advertising),
            include: ADVERTISING_INCLUDE
        });
        return this.toAdvertising(saved);
    }

    private toDatabase(advertising: AdvertisingModel): any {
        return {
            id: advertising.id,
            company_id: advertising.company.id,
            type: advertising.type,
            title: advertising.title,
            description: advertising.description,
            link: advertising.link ?? null,
            is_active: advertising.is_active,
            is_deleted: advertising.is_deleted,
            expires_at: advertising.expires_at,
            moderation: advertising.moderation,
            moderation_note: advertising.moderation_note,
        };
    }

    private toAdvertising(advertising: any): AdvertisingModel {
        const c = advertising.company;
        return {
            id: advertising.id,
            company: {
                id: c.id,
                name: c.name,
                number: c.number,
                email: c.email,
                account: c.account,
                password: c.password,
                address: c.address,
                front_text_color: c.front_text_color,
                back_text_color: c.back_text_color,
                front_background_color: c.front_background_color,
                back_background_color: c.back_background_color,
                slogan: c.slogan,
                logo: c.logo,
                locked: c.locked,
                advertising: c.advertising,
                worker: c.worker,
                susbcriber: c.subscribers
            },
            type: advertising.type,
            title: advertising.title,
            description: advertising.description,
            link: advertising.link,
            created_at: advertising.created_at,
            updated_at: advertising.updated_at,
            is_active: advertising.is_active,
            is_deleted: advertising.is_deleted,
            expires_at: advertising.expires_at,
            moderation: advertising.moderation,
            moderation_note: advertising.moderation_note,
        };
    }

    /**
     * Désactive les stories dont la durée de diffusion est écoulée.
     * Une seule requête, idempotente. Renvoie le nombre de stories désactivées.
     */
    async deactivateExpired(now: Date = new Date()): Promise<number> {
        const result = await this.prisma.advertising.updateMany({
            where: {
                is_active: true,
                OR: [
                    { expires_at: { lte: now } },
                    // Pubs antérieures aux stories de 24 h (sans échéance) : jamais diffusées, donc inactives.
                    { expires_at: null, moderation: 'approved' },
                ],
            },
            data: { is_active: false },
        });
        return result.count;
    }
}
