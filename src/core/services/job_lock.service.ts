import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "src/prisma.service";

/**
 * Exécution exclusive d'une tâche planifiée entre plusieurs réplicas
 * (Kubernetes) grâce à un verrou consultatif PostgreSQL.
 *
 * - `pg_try_advisory_xact_lock` est non bloquant : les autres pods voient le
 *   verrou pris et sautent la tâche immédiatement.
 * - Verrou de TRANSACTION : il est libéré automatiquement en fin de
 *   transaction, même si le pod plante ou est arrêté (aucun verrou orphelin).
 * - Ne remplace pas l'idempotence des tâches : c'est une seconde barrière
 *   (horloges décalées entre pods, redémarrage en cours d'exécution…).
 *
 * Variable d'environnement : SCHEDULED_JOBS_ENABLED=false désactive les
 * tâches sur un déploiement donné (ex. pods dédiés au trafic uniquement).
 */
@Injectable()
export class JobLockService {

    private readonly logger = new Logger(JobLockService.name);

    constructor(private readonly prisma: PrismaService) {}

    get enabled(): boolean {
        return (process.env.SCHEDULED_JOBS_ENABLED ?? 'true').toLowerCase() !== 'false';
    }

    /**
     * Exécute `task` seulement si ce pod obtient le verrou `name`.
     * @param timeoutMs  Durée maximale de la tâche (le verrou est tenu pendant ce temps).
     */
    async runExclusive(name: string, task: () => Promise<void>, timeoutMs = 10 * 60 * 1000): Promise<void> {
        if (!this.enabled) return;
        try {
            await this.prisma.$transaction(
                async (tx) => {
                    const [{ locked }] = await tx.$queryRaw<{ locked: boolean }[]>`
                        SELECT pg_try_advisory_xact_lock(hashtext(${name})) AS locked`;
                    if (!locked) {
                        this.logger.debug(`« ${name} » déjà en cours sur un autre pod, ignorée.`);
                        return;
                    }
                    this.logger.log(`« ${name} » démarrée sur ce pod (${process.env.HOSTNAME ?? 'local'}).`);
                    await task();
                },
                { timeout: timeoutMs, maxWait: 10_000 },
            );
        } catch (e) {
            this.logger.error(`« ${name} » a échoué`, e as Error);
        }
    }
}
