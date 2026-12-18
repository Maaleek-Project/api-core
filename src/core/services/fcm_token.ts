import { PrismaService } from "src/prisma.service";
import { isRealFcmToken } from "../domain/network/company_move";

/** Valeur de remplacement (unique) quand un compte n'a plus de jeton FCM valide. */
export const detachedFcmToken = (accountId: string) => `${accountId}@fcm`;

/**
 * Un téléphone = un jeton FCM = un compte (colonne unique).
 * Libère le jeton des autres comptes (ancien compte connecté sur le même téléphone)
 * pour qu'il puisse être rattaché à `accountId`.
 */
export async function releaseFcmToken(prisma: PrismaService, token: string | null | undefined, accountId: string): Promise<void> {
    if (!isRealFcmToken(token)) return;
    const holders = await prisma.account.findMany({ where: { fcm_token: token, NOT: { id: accountId } }, select: { id: true } });
    for (const h of holders) {
        await prisma.account.update({ where: { id: h.id }, data: { fcm_token: detachedFcmToken(h.id) } });
    }
}
