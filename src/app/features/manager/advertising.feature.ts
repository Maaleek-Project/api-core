import { dailySeries } from "src/core/domain/insights/insights.util";
import { storyExpiry } from "src/core/domain/advertising/advertising.policy";
import { Injectable } from "@nestjs/common";
import { CompanyRepo } from "src/app/repo/company_repo";
import { ApiResponse, ApiResponseUtil } from "src/app/utils/api-response.util";
import { AccountDtm } from "src/core/domain/dtms/account.dtm";
import { R2Service } from "src/core/services/r2.service";
import { CreateAdvertisingContext } from "src/app/context/advertising.context";
import * as fs from 'fs';
import { validateVideoDuration } from "src/validators/file.validator";
import { v4 as uuidv4 } from 'uuid';
import { AdvertisingRepo } from "src/app/repo/advertising_repo";
import { AdvertisingModel } from "src/core/domain/models/advertising.model";
import { AdvertisingType } from "@prisma/client";
import { AdvertisingDtm } from "src/core/domain/dtms/adversiting.dtm";
import { CompanyAdvertisingsDtm } from "src/core/domain/dtms/company_advertisings.dtm";
import { CompanyModel } from "src/core/domain/models/company.model";
import { AdvertisingViewRepo } from "src/app/repo/advertising_view_repo";
import { PlatformSettingsService } from "src/core/services/platform_settings.service";

@Injectable()
export class AdvertisingFeature {

    constructor(
        private readonly companyRepo: CompanyRepo,
        private readonly r2Service: R2Service,
        private readonly advertisingRepo: AdvertisingRepo,
        private readonly advertisingViewRepo: AdvertisingViewRepo,
        private readonly platformSettings: PlatformSettingsService,
    ) {}

    async createAdvertising(accountDtm: AccountDtm, context: CreateAdvertisingContext, file?: Express.Multer.File): Promise<ApiResponse<AdvertisingDtm>> {
        try {
            const company = await this.companyRepo.findByAccount(accountDtm.id);

            if (company == null) {
                return ApiResponseUtil.error('', 'Company not found .', 'not_found');
            }

            const type = context.type.toUpperCase() as AdvertisingType;
            let link: string | undefined = undefined;

            if (type === AdvertisingType.TEXT) {
                // Pas de fichier requis — juste le lien optionnel
                link = context.link ?? undefined;

            } else {
                // Fichier obligatoire pour IMAGE et VIDEO
                if (!file) {
                    return ApiResponseUtil.error('Fichier requis', `Un fichier média est obligatoire pour le type ${context.type} .`, 'bad_request');
                }

                const isImage = file.mimetype.startsWith('image/');
                const isVideo = file.mimetype.startsWith('video/');

                if (type === AdvertisingType.IMAGE && !isImage) {
                    fs.unlinkSync(file.path);
                    return ApiResponseUtil.error('', 'Le fichier doit être une image .', 'bad_request');
                }

                if (type === AdvertisingType.VIDEO && !isVideo) {
                    fs.unlinkSync(file.path);
                    return ApiResponseUtil.error('', 'Le fichier doit être une vidéo .', 'bad_request');
                }

                if (type === AdvertisingType.VIDEO) {
                    let isValidDuration: boolean;
                    try {
                        isValidDuration = await validateVideoDuration(file.path, 10);
                    } catch {
                        fs.unlinkSync(file.path);
                        return ApiResponseUtil.error('', 'Impossible de valider la durée de la vidéo .', 'internal_error');
                    }

                    if (!isValidDuration) {
                        fs.unlinkSync(file.path);
                        return ApiResponseUtil.error('', 'La durée de la vidéo ne doit pas dépasser 10 secondes .', 'bad_request');
                    }
                }

                const folder = type === AdvertisingType.IMAGE
                    ? 'maaleek/advertisings/images'
                    : 'maaleek/advertisings/videos';

                const buffer = fs.readFileSync(file.path);
                link = await this.r2Service.uploadFile(file.filename, buffer, file.mimetype, folder);
                fs.unlinkSync(file.path);
            }

            // Validation administrateur activée : la pub attend l'accord de Maaleek avant diffusion
            // (les 24 h de diffusion démarrent à la validation).
            const needsReview = (await this.platformSettings.get()).ads_validation;
            const advertisingModel: AdvertisingModel = {
                id: uuidv4(),
                company,
                type,
                title: context.title,
                description: context.description,
                link,
                is_active: !needsReview,
                expires_at: needsReview ? null : storyExpiry(),
                moderation: needsReview ? 'pending' : 'approved',
            };

            const advertising = await this.advertisingRepo.save(advertisingModel);
            return ApiResponseUtil.ok(
                AdvertisingDtm.fromAdvertisingDtm(advertising),
                '',
                needsReview ? 'Publicité envoyée : elle sera diffusée dès sa validation par Maaleek .' : 'Publicité créée avec succès 🎉 .',
            );

        } catch (e) {
            if (file && fs.existsSync(file.path)) {
                fs.unlinkSync(file.path);
            }
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    /**
     * Publicité appartenant à l'entreprise connectée, sinon `null`.
     * Empêche une entreprise d'agir sur les publicités d'une autre.
     */
    private async ownedAdvertising(id: string, accountDtm: AccountDtm) {
        const company = await this.companyRepo.findByAccount(accountDtm.id);
        if (company == null) return null;
        const advertising = await this.advertisingRepo.findById(id);
        if (advertising == null || advertising.company.id !== company.id) return null;
        return advertising;
    }

    async listingAdvertisings(accountDtm: AccountDtm): Promise<ApiResponse<AdvertisingDtm[]>> {
        try {
            const company = await this.companyRepo.findByAccount(accountDtm.id);

            if (company == null) {
                return ApiResponseUtil.error('', 'Company not found .', 'not_found');
            }

            const advertisings = await this.advertisingRepo.findByCompanyId(company.id);
            const stats = await this.advertisingViewRepo.statsByAdvertisings(advertisings.map(a => a.id));
            const list = advertisings
                .sort((a, b) => (b.created_at?.getTime() ?? 0) - (a.created_at?.getTime() ?? 0))
                .map(a => AdvertisingDtm.withStats(a, stats.get(a.id)));
            return ApiResponseUtil.ok(list, '', 'Liste des publicités récupérée 🎉 .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async detailAdvertising(id: string, accountDtm: AccountDtm): Promise<ApiResponse<AdvertisingDtm>> {
        try {
            const advertising = await this.ownedAdvertising(id, accountDtm);
            if (!advertising) return ApiResponseUtil.error('', 'Publicité introuvable .', 'not_found');
            const stats = await this.advertisingViewRepo.statsByAdvertisings([id]);
            return ApiResponseUtil.ok(AdvertisingDtm.withStats(advertising, stats.get(id)), '', 'Publicité récupérée .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    /** Statistiques d'une publicité : vues, vues uniques, vues par jour, spectateurs. */
    async statsAdvertising(id: string, accountDtm: AccountDtm, days = 14) {
        try {
            const advertising = await this.ownedAdvertising(id, accountDtm);
            if (!advertising) return ApiResponseUtil.error('', 'Publicité introuvable .', 'not_found');

            const since = new Date();
            since.setUTCHours(0, 0, 0, 0);
            since.setUTCDate(since.getUTCDate() - (days - 1));

            const [stats, dates, viewers] = await Promise.all([
                this.advertisingViewRepo.statsByAdvertisings([id]),
                this.advertisingViewRepo.viewDates([id], since),
                this.advertisingViewRepo.topViewers(id),
            ]);

            return ApiResponseUtil.ok({
                ad_id: id,
                views: stats.get(id)?.views ?? 0,
                unique_views: stats.get(id)?.unique ?? 0,
                views_per_day: dailySeries(dates, since, days),
                viewers,
            }, '', 'Statistiques récupérées .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async toogleAdvertising(id : string, accountDtm: AccountDtm) : Promise<ApiResponse<AdvertisingDtm>>  {
        try {
            const advertising = await this.ownedAdvertising(id, accountDtm);
            if(!advertising){
                return ApiResponseUtil.error('', 'Advertising not found .', 'not_found');
            }
            if (advertising.is_deleted) {
                return ApiResponseUtil.error('', 'Une publicité supprimée ne peut pas être réactivée .', 'not_found');
            }
            if (!advertising.is_active && (advertising.moderation ?? 'approved') !== 'approved') {
                return ApiResponseUtil.error(
                    advertising.moderation === 'pending' ? 'En attente de validation' : 'Publicité refusée',
                    advertising.moderation === 'pending'
                        ? 'Cette publicité sera diffusée dès sa validation par Maaleek .'
                        : 'Cette publicité a été refusée par Maaleek et ne peut pas être diffusée .',
                    'not_found',
                );
            }
            advertising.is_active = !advertising.is_active;
            // Réactiver une story la republie pour une nouvelle période de 24 h.
            if (advertising.is_active) advertising.expires_at = storyExpiry();
            const saved = await this.advertisingRepo.save(advertising);
            const stats = await this.advertisingViewRepo.statsByAdvertisings([id]);
            return ApiResponseUtil.ok(AdvertisingDtm.withStats(saved, stats.get(id)), '', 'Advertising updated .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async deleteAdvertising(id : string, accountDtm: AccountDtm) : Promise<ApiResponse<AdvertisingDtm>>  {
        try {
            const advertising = await this.ownedAdvertising(id, accountDtm);
            if(!advertising){
                return ApiResponseUtil.error('', 'Advertising not found .', 'not_found');
            }
            advertising.is_deleted = true;
            advertising.is_active = false;
            const saved = await this.advertisingRepo.save(advertising);
            const stats = await this.advertisingViewRepo.statsByAdvertisings([id]);
            return ApiResponseUtil.ok(AdvertisingDtm.withStats(saved, stats.get(id)), '', 'Advertising deleted .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }

    async recordView(accountId: string, advertisingId: string): Promise<ApiResponse<{ advertising_id: string; views_count: number }>> {
        try {
            const advertising = await this.advertisingRepo.findById(advertisingId);
            if (!advertising) {
                return ApiResponseUtil.error('', 'Publicité introuvable .', 'not_found');
            }

            await this.advertisingViewRepo.save({
                id             : uuidv4(),
                advertising_id : advertisingId,
                account_id     : accountId,
            });

            const views_count = await this.advertisingViewRepo.countByAdvertisingId(advertisingId);

            return ApiResponseUtil.ok(
                { advertising_id: advertisingId, views_count },
                '',
                'Vue enregistrée .',
            );
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue .', 'internal_error');
        }
    }

    async listingAllByCompany(accountId: string): Promise<ApiResponse<CompanyAdvertisingsDtm[]>> {
        try {
            const allAds = await this.advertisingRepo.findAll();

            // État « vu » propre à l'utilisateur connecté.
            const viewedIds = await this.advertisingViewRepo.viewedIdsByAccount(accountId, allAds.map(ad => ad.id));

            // Groupement par entreprise en préservant l'ordre d'apparition
            const grouped = new Map<string, { company: CompanyModel; ads: AdvertisingModel[] }>();
            for (const ad of allAds) {
                if (!grouped.has(ad.company.id)) {
                    grouped.set(ad.company.id, { company: ad.company, ads: [] });
                }
                grouped.get(ad.company.id)!.ads.push(ad);
            }

            const result = Array.from(grouped.values())
                .map(({ company, ads }) => CompanyAdvertisingsDtm.fromGroup(company, ads, viewedIds));

            return ApiResponseUtil.ok(result, '', 'Publicités groupées par entreprise 🎉 .');
        } catch (e) {
            return ApiResponseUtil.error('Erreur interne', 'Une erreur inattendue est survenue, merci de bien vouloir réessayer .', 'internal_error');
        }
    }
}
