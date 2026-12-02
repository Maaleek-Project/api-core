import { Injectable, Logger } from "@nestjs/common";
import { ExchangeRequestStatus, NotificationType } from "@prisma/client";
import { v4 as uuidv4 } from 'uuid';
import { NotificationRepo } from "src/app/repo/notification_repo";
import { AccountModel } from "src/core/domain/models/account.model";
import { FirebaseService } from "src/core/services/firebase.service";
import { PrismaService } from "src/prisma.service";
import { CompanyMove, companyMoveMessage, isRealFcmToken } from "src/core/domain/network/company_move";


/**
 * Prévient le réseau d'une personne (contacts avec qui un échange de cartes a été accepté,
 * dans un sens ou dans l'autre) quand elle rejoint ou quitte une entreprise.
 */
@Injectable()
export class NetworkNotifier {
    private readonly logger = new Logger(NetworkNotifier.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly notificationRepo: NotificationRepo,
        private readonly firebaseService: FirebaseService,
    ) {}

    /** Comptes du réseau de `account_id` (hors lui-même, hors comptes verrouillés). */
    async network(account_id: string): Promise<{ id: string; fcm_token: string }[]> {
        const exchanges = await this.prisma.exchangeRequest.findMany({
            where: {
                status: ExchangeRequestStatus.ACCEPTED,
                OR: [{ sender_id: account_id }, { recipient_id: account_id }],
            },
            select: { sender_id: true, recipient_id: true },
        });
        const ids = new Set(exchanges.map(e => (e.sender_id === account_id ? e.recipient_id : e.sender_id)));
        ids.delete(account_id);
        if (ids.size === 0) return [];
        return this.prisma.account.findMany({
            where: { id: { in: [...ids] }, locked: false },
            select: { id: true, fcm_token: true },
        });
    }

    /**
     * Notifie le réseau. Ne lève jamais d'erreur : l'annonce ne doit pas faire échouer
     * l'ajout ou le retrait d'un employé. Retourne le nombre de contacts prévenus.
     */
    async announceCompanyMove(account: AccountModel, company_name: string, move: CompanyMove): Promise<number> {
        try {
            const contacts = await this.network(account.id);
            if (contacts.length === 0) return 0;

            const u = account.user;
            const person = [u?.civility, u?.name, u?.surname].filter(Boolean).join(' ');
            const { title, message } = companyMoveMessage(person, company_name, move);

            await this.notificationRepo.saveMany(contacts.map(c => ({
                id: uuidv4(),
                account: { id: c.id } as AccountModel,
                title,
                message,
                type: NotificationType.COMPANY_MOVE,
            })));

            await Promise.allSettled(
                contacts
                    .filter(c => isRealFcmToken(c.fcm_token))
                    .map(c => this.firebaseService.toPush(c.fcm_token, title, message)),
            );
            return contacts.length;
        } catch (e) {
            this.logger.warn(`Annonce réseau impossible (${account.id}) : ${(e as Error).message}`);
            return 0;
        }
    }
}
