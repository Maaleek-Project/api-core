import { Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { AdvertisingRepo } from "src/app/repo/advertising_repo";
import { JobLockService } from "src/core/services/job_lock.service";

/**
 * Fin de diffusion des stories : passe à `is_active = false` les publicités
 * publiées depuis plus de 24 h.
 *
 * La liste envoyée à l'application filtre déjà sur `expires_at` (disparition
 * à l'heure exacte) ; cette tâche aligne l'état en base pour le tableau de
 * bord des entreprises et les statistiques.
 */
@Injectable()
export class AdvertisingJobs {

    private readonly logger = new Logger(AdvertisingJobs.name);

    constructor(
        private readonly advertisingRepo: AdvertisingRepo,
        private readonly jobLock: JobLockService,
    ) {}

    @Cron(CronExpression.EVERY_10_MINUTES, { name: 'expire-stories' })
    async expireStories(): Promise<void> {
        await this.jobLock.runExclusive('maaleek:expire-stories', async () => {
            const count = await this.advertisingRepo.deactivateExpired();
            if (count > 0) this.logger.log(`${count} story(s) expirée(s) désactivée(s).`);
        });
    }
}
