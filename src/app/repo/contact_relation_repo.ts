import { Injectable } from "@nestjs/common";
import { ContactRelation, ExchangeRequestStatus, Prisma } from "@prisma/client";
import { PrismaService } from "src/prisma.service";

@Injectable()
export class ContactRelationRepo {

    constructor(private readonly prisma: PrismaService) {}

    async findAllByOwner(owner_id: string): Promise<(ContactRelation & { contact: { user_id: string } })[]> {
        return this.prisma.contactRelation.findMany({
            where: { owner_id },
            include: { contact: { select: { user_id: true } } },
        });
    }

    async find(owner_id: string, contact_id: string): Promise<ContactRelation | null> {
        return this.prisma.contactRelation.findUnique({ where: { owner_id_contact_id: { owner_id, contact_id } } });
    }

    async upsert(owner_id: string, contact_id: string, data: Prisma.ContactRelationUncheckedUpdateInput): Promise<ContactRelation> {
        return this.prisma.contactRelation.upsert({
            where: { owner_id_contact_id: { owner_id, contact_id } },
            update: data,
            create: { owner_id, contact_id, ...(data as any) },
        });
    }

    /**
     * Date d'obtention de la carte du contact (échange accepté), ou `null`
     * si le propriétaire ne possède pas cette carte.
     */
    async cardReceivedAt(owner_id: string, contact_id: string): Promise<Date | null> {
        const exchange = await this.prisma.exchangeRequest.findFirst({
            where: { sender_id: contact_id, recipient_id: owner_id, status: ExchangeRequestStatus.ACCEPTED },
            select: { updated_at: true },
        });
        return exchange?.updated_at ?? null;
    }

    /**
     * Relances arrivées à échéance, non encore notifiées.
     * Marquage atomique : un rappel n'est envoyé qu'une fois, même si
     * plusieurs instances exécutent la tâche planifiée.
     */
    /** Relances programmées d'un compte sur [from, until[, la plus proche d'abord. */
    async upcomingReminders(owner_id: string, from: Date, until: Date) {
        return this.prisma.contactRelation.findMany({
            where: { owner_id, reminder_notified: false, reminder_at: { gte: from, lt: until } },
            orderBy: { reminder_at: 'asc' },
            select: { reminder_reason: true, contact: { select: { user: { select: { civility: true, name: true, surname: true } } } } },
        });
    }

    async claimDueReminders(now: Date, limit = 500) {
        const due = await this.prisma.contactRelation.findMany({
            where: { reminder_at: { lte: now }, reminder_notified: false },
            take: limit,
            include: {
                owner: { select: { id: true, fcm_token: true, notify_reminders: true } },
                contact: { select: { user: { select: { civility: true, name: true, surname: true } } } },
            },
        });
        const claimed: typeof due = [];
        for (const r of due) {
            const res = await this.prisma.contactRelation.updateMany({
                where: { id: r.id, reminder_notified: false },
                data: { reminder_notified: true },
            });
            if (res.count > 0) claimed.push(r);
        }
        return claimed;
    }
}
