import { generateTempPassword } from "src/core/domain/auth/temp_password";
import { Injectable } from "@nestjs/common";
import { CreateWorkerContext, SearchWorkerContext } from "src/app/context/worker.context";
import { AccountRepo } from "src/app/repo/account_repo";
import { CompanyRepo } from "src/app/repo/company_repo";
import { ResourceRepo } from "src/app/repo/resource_repo";
import { BusinessCardRepo } from "src/app/repo/business_card_repo";
import { UserRepo } from "src/app/repo/user_repo";
import { WorkerRepo } from "src/app/repo/worker_repo";
import { ApiResponse, ApiResponseUtil } from "src/app/utils/api-response.util";
import { AccountDtm } from "src/core/domain/dtms/account.dtm";
import { WorkerDtm } from "src/core/domain/dtms/worker.dtm";
import { AccountModel } from "src/core/domain/models/account.model";
import { CompanyModel } from "src/core/domain/models/company.model";
import { CountryModel } from "src/core/domain/models/country.model";
import { EntityModel } from "src/core/domain/models/entity.model";
import { UserModel } from "src/core/domain/models/user.model";
import { WorkerModel } from "src/core/domain/models/worker.model";
import { AuthentificationService } from "src/core/services/authenfication.service";
import { FirebaseService } from "src/core/services/firebase.service";
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from "src/prisma.service";
import { CustomerDtm } from "src/core/domain/dtms/customer.dtm";
import { NetworkNotifier } from "src/app/features/shared/network_notifier";
import { ShareRepo } from "src/app/repo/share_repo";
import { ReminderRepo } from "src/app/repo/reminder_repo";

@Injectable()
export class WorkerFeature {

    constructor(
        private readonly prisma: PrismaService,
        private readonly accountRepo: AccountRepo,
        private readonly workerRepo: WorkerRepo,
        private readonly companyRepo: CompanyRepo,
        private readonly resourceRepo: ResourceRepo,
        private readonly userRepo: UserRepo,
        private readonly businessCardRepo: BusinessCardRepo,
        private readonly authentificationService: AuthentificationService,
        private readonly firebaseService: FirebaseService,
        private readonly networkNotifier: NetworkNotifier,
        private readonly shareRepo: ShareRepo,
        private readonly reminderRepo: ReminderRepo,
    ) {}

    async addWorker(context: CreateWorkerContext, accountDtm: AccountDtm): Promise<ApiResponse<WorkerDtm>> {
        try {
            const [country, account, company] = await Promise.all([
                this.resourceRepo.findCountry(context.country_id),
                this.accountRepo.fetchByLogin(context.number, context.country_id),
                this.companyRepo.findByAccount(accountDtm.id),
            ]);

            if (country == null) {
                return ApiResponseUtil.error('', 'Country not found .', 'not_found');
            }

            if (company == null) {
                return ApiResponseUtil.error('', 'Company not found .', 'not_found');
            }

            let worker: WorkerModel; 
                if (account != null) {
                    return ApiResponseUtil.error('', 'Account already exists .', 'conflict');
                }

                const find_user: UserModel | null = await this.userRepo.findByEmailOrNumber(context.email, context.number);

                if (find_user != null) {
                    return ApiResponseUtil.error('', 'Number or email already used .', 'conflict');
                }

                const password = await this.authentificationService.hashPassword(generateTempPassword());
                const entity: EntityModel = await this.resourceRepo.findEntityByCode("Customer") as EntityModel;

                const newUser: UserModel = { id: uuidv4(), civility: context.civility, name: context.name, surname: context.surname, number: context.number, email: context.email };
                const newAccount: AccountModel = { id: uuidv4(), login: context.email, password, user: newUser, country: country!, entity, fcm_token: `${context.number}@fcm.com` , document_id : "" };
                const to_save: WorkerModel = { id: uuidv4(), account: newAccount, company };

                worker = await this.prisma.$transaction(async (tx) => {
                    const savedUser = await this.userRepo.save(newUser, tx);
                    newAccount.user = savedUser;
                    const savedAccount = await this.accountRepo.save(newAccount, tx);
                    to_save.account = savedAccount;
                    return this.workerRepo.save(to_save, tx);
                },{
                    timeout: 20000,
                });
            

            return ApiResponseUtil.ok(WorkerDtm.fromWorkerDtm(worker), '', 'Worker created 🎉 .');

        } catch (e) {
            return ApiResponseUtil.error('', "Failed to create worker .", "internal_error");
        }
    }

    async addExistingWorker(context: SearchWorkerContext, accountDtm : AccountDtm ): Promise<ApiResponse<WorkerDtm>> {
        try {
            const country = await this.resourceRepo.findCountry(context.country_id);
            if (country == null) {
                return ApiResponseUtil.error('', 'Country not found .', 'not_found');
            }
            const account = await this.accountRepo.fetchByLogin(context.number, country.id);
            if (account == null) {
                return ApiResponseUtil.error('', 'Account not found .', 'not_found');
            }

            const company = await this.companyRepo.findByAccount(accountDtm.id)

            if (company == null) {
                return ApiResponseUtil.error('', 'Company not found .', 'not_found');
            }

            const business_card = await this.businessCardRepo.findByUserId(account.user.id);


                if (business_card == null) {
                    return ApiResponseUtil.error('', 'Business card not found .', 'not_found');
                }

                const active = await this.workerRepo.findActiveByAccount(account.id);

                if (active != null) {
                    return ApiResponseUtil.error('', 'This worker is already registered .', 'conflict');
                }

                // Ancien employé de cette entreprise : on le réintègre (une seule fiche par entreprise).
                const former = await this.workerRepo.findByAccountAndCompany(account.id, company.id);
                const to_save: WorkerModel = former != null
                    ? { ...former, state: 'in_office' }
                    : { id: uuidv4(), account, company };

                const worker = await this.prisma.$transaction(async (tx) => {
                    const savedWorker = await this.workerRepo.save(to_save, tx);
                    business_card.company = company;
                    await this.businessCardRepo.save(business_card, tx);
                    return savedWorker;
                },{
                    timeout: 20000,
                });

                await this.firebaseService.toPush(account.fcm_token!, 'Travailleur ajouté 🎉', `Vous avez été ajouté en tant que travailleur dans l'entreprise. ${company.name}`);
                // Son réseau est prévenu en arrière-plan (sans bloquer la réponse).
                void this.networkNotifier.announceCompanyMove(account, company.name, 'joined');

                return ApiResponseUtil.ok(WorkerDtm.fromWorkerDtm(worker), '', 'Worker created 🎉 .');
        }
        catch (e) {
            return ApiResponseUtil.error('', "Failed to added worker .", "internal_error");
        }
    }


    async checkWorker(context : SearchWorkerContext) : Promise<ApiResponse<CustomerDtm | null>> {
        try {
            const country = await this.resourceRepo.findCountry(context.country_id);

            if (country == null) {
                return ApiResponseUtil.error('', 'Country not found .', 'not_found');
            }

            const account = await this.accountRepo.fetchByLogin(context.number, country.id);

            if (account == null) {
                return ApiResponseUtil.error('', 'Account not found .', 'not_found');
            }

            // Seul un emploi en cours empêche l'ajout (un ex-employé peut rejoindre une autre entreprise).
            const worker = await this.workerRepo.findActiveByAccount(account.id);

            if (worker != null) {
                return ApiResponseUtil.error('', 'This worker is already registered .', 'conflict');
            }

            return ApiResponseUtil.ok(CustomerDtm.fromCustomerDtm(AccountDtm.fromAccountDtm(account)), '', 'Customer found 🎉 .');

        } catch (e) {
            return ApiResponseUtil.error('', "Failed to find customer .", "internal_error");

        }
    }

    async listingWorkers(state:string, accountDtm: AccountDtm): Promise<ApiResponse<WorkerDtm[]>> {
        const company: CompanyModel | null = await this.companyRepo.findByAccount(accountDtm.id);

        if (company == null) {
            return ApiResponseUtil.error('', 'Company not found .', 'not_found');
        }

        const workers = await this.workerRepo.findByCompany(state,company.id);
        const ids = workers.map(w => w.account.id);
        const [shares, reminders] = await Promise.all([this.shareRepo.datesBySenders(ids), this.reminderRepo.datesByAccounts(ids)]);
        return ApiResponseUtil.ok(workers.map(worker =>
            WorkerDtm.fromWorkerDtm(worker, shares.get(worker.account.id), reminders.get(worker.account.id))), '', 'Workers listed 🎉 .');
    }

    /** Employé appartenant à l'entreprise connectée, sinon `null`. */
    private async ownedWorker(id: string, accountDtm: AccountDtm) {
        const company = await this.companyRepo.findByAccount(accountDtm.id);
        if (company == null) return null;
        const worker = await this.workerRepo.findById(id);
        if (worker == null || worker.company.id !== company.id) return null;
        return { worker, company };
    }

    /** Rattache (ou détache) la carte de visite de l'employé à l'entreprise. */
    private async linkCard(worker: WorkerModel, company: CompanyModel | null, tx?: any): Promise<void> {
        const card = await this.businessCardRepo.findByUserId(worker.account.user.id);
        if (card == null) return;
        if (company == null) {
            // On ne détache que si la carte affiche encore CETTE entreprise.
            if (card.company?.id !== worker.company.id) return;
            card.company = undefined;
        } else {
            card.company = company;
        }
        await this.businessCardRepo.save(card, tx);
    }

    async removeWorker(worker_id: string, accountDtm: AccountDtm): Promise<ApiResponse<WorkerDtm>> {
        try {
            const owned = await this.ownedWorker(worker_id, accountDtm);
            if (owned == null) {
                return ApiResponseUtil.error('', 'Worker not found .', 'not_found');
            }
            const { worker } = owned;
            worker.state = 'out_of_service';

            const saved = await this.prisma.$transaction(async (tx) => {
                const s = await this.workerRepo.save(worker, tx);
                await this.linkCard(worker, null, tx);
                return s;
            }, { timeout: 20000 });

            void this.networkNotifier.announceCompanyMove(worker.account, owned.company.name, 'left');
            return ApiResponseUtil.ok(WorkerDtm.fromWorkerDtm(saved), '', 'Worker removed 🎉 .');
        } catch (e) {
            return ApiResponseUtil.error('', "Failed to remove worker .", "internal_error");
        }
    }

    /** Réintègre un ex-employé (s'il n'est pas en poste ailleurs entre-temps). */
    async reintegrateWorker(worker_id: string, accountDtm: AccountDtm): Promise<ApiResponse<WorkerDtm>> {
        try {
            const owned = await this.ownedWorker(worker_id, accountDtm);
            if (owned == null) {
                return ApiResponseUtil.error('', 'Worker not found .', 'not_found');
            }
            const { worker, company } = owned;
            if (worker.state === 'in_office') {
                return ApiResponseUtil.error('', 'Cet employé est déjà en poste .', 'conflict');
            }
            const elsewhere = await this.workerRepo.findActiveByAccount(worker.account.id, worker.id);
            if (elsewhere != null) {
                return ApiResponseUtil.error('Réintégration impossible', 'Cette personne travaille actuellement dans une autre entreprise .', 'conflict');
            }

            worker.state = 'in_office';
            const saved = await this.prisma.$transaction(async (tx) => {
                const s = await this.workerRepo.save(worker, tx);
                await this.linkCard(worker, company, tx);
                return s;
            }, { timeout: 20000 });

            if (worker.account.fcm_token) {
                await this.firebaseService.toPush(worker.account.fcm_token, 'Bon retour 🎉', `Vous avez été réintégré dans l'entreprise ${company.name}.`);
            }
            void this.networkNotifier.announceCompanyMove(worker.account, company.name, 'joined');
            return ApiResponseUtil.ok(WorkerDtm.fromWorkerDtm(saved), '', 'Worker reintegrated 🎉 .');
        } catch (e) {
            return ApiResponseUtil.error('', "Failed to reintegrate worker .", "internal_error");
        }
    }

    /** Fiche détaillée, avec l'historique dans les autres entreprises. */
    async detailWorker(worker_id: string, accountDtm: AccountDtm): Promise<ApiResponse<WorkerDtm>> {
        try {
            const owned = await this.ownedWorker(worker_id, accountDtm);
            if (owned == null) {
                return ApiResponseUtil.error('', 'Worker not found .', 'not_found');
            }
            const id = owned.worker.account.id;
            const [shares, reminders] = await Promise.all([this.shareRepo.datesBySenders([id]), this.reminderRepo.datesByAccounts([id])]);
            const dtm = WorkerDtm.fromWorkerDtm(owned.worker, shares.get(id), reminders.get(id));
            const history = await this.workerRepo.findHistory(owned.worker.account.id, owned.company.id);
            dtm.previous_companies = history.map(h => ({
                company_id: h.company_id,
                company_name: h.company.name,
                from: h.created_at,
                to: h.state === 'out_of_service' ? h.updated_at : null,
            }));
            return ApiResponseUtil.ok(dtm, '', 'Worker detail 🎉 .');
        } catch (e) {
            return ApiResponseUtil.error('', "Failed to load worker .", "internal_error");
        }
    }
}
