import { Advertising } from "@prisma/client";
import { CompanyModel } from "../models/company.model";
import { AccountDtm } from "./account.dtm";
import { CountryDtm } from "./country.dtm";
import { WorkerDtm } from "./worker.dtm";
import { WorkerModel } from "../models/worker.model";
import { AdvertisingDtm } from "./adversiting.dtm";
import { CompanySubscriberDtm } from "./company_subscriber.dtm";

export class CompanyDtm {
    id: string;
    number: string;
    email: string;
    name: string;
    address: string;
    logo : string;
    owner : {
        username : string;
        number : string;
    };
    locked : boolean;
    pubs : number;
    workers : number;
    susbcribers : number;
    /** Total des cartes partagées par les employés pendant leur présence dans l'entreprise. */
    shares : number = 0;
    /** Total des relances faites par les employés pendant leur présence. */
    reminders : number = 0;
    /** Cartes de visite rattachées à l'entreprise (collaborateurs en poste). */
    cards : number = 0;
    details : {
        employees : WorkerDtm[],
        advertisements : AdvertisingDtm[],
        subscribers : CompanySubscriberDtm[]
        former_employees : WorkerDtm[],
        business_subscription : {
            libelle : string ,
            expired_at : string ,
            price : number
        } | null
    } ;
    created_at?: Date;

    constructor(id: string, number: string, email: string, name: string, address: string, logo : string, account: AccountDtm, locked : boolean , pubs : number, workers : number, susbcribers : number,
        details : {
            employees : WorkerDtm[],
            advertisements : AdvertisingDtm[],
            subscribers : CompanySubscriberDtm[]
            former_employees : WorkerDtm[],
            business_subscription : {
                libelle : string ,
                expired_at : string ,
                price : number
            } | null
        }, created_at?: Date
    ) {
        this.id = id;
        this.number = `+${account.country.code} ${number}`;
        this.email = email;
        this.name = name;
        this.logo = logo;
        this.address = address;
        this.owner = {
            username : `${account.user.name} ${account.user.surname}`,
            number : `+${account.country.code} ${account.user.number}`
        };
        this.locked = locked;
        this.created_at = created_at;
        this.pubs = pubs;
        this.workers = workers;
        this.susbcribers = susbcribers;
        this.details = details;

    }

    /** @param shares dates des partages par compte (cf. ShareRepo.datesBySenders) ; optionnel. */
    static fromCompanyDtm(company: CompanyModel, shares?: Map<string, Date[]>, reminders?: Map<string, Date[]>): CompanyDtm {
        const toWorker = (w: WorkerModel) =>
            WorkerDtm.fromWorkerDtm(w, shares?.get(w.account.id) ?? [], reminders?.get(w.account.id) ?? []);
        const employees = company.worker?.filter(w => w.state === 'in_office').map(toWorker) ?? [];
        const former = company.worker?.filter(w => w.state === 'out_of_service').map(toWorker) ?? [];

        const dtm = new CompanyDtm(
            company.id, 
            company.number, 
            company.email, 
            company.name,
            company.address, 
            company.logo ?? "",
            AccountDtm.fromAccountDtm(company.account), 
            company.locked ?? false , 
            company.advertising?.length ?? 0 , 
            employees.length,
            company.susbcriber?.length ?? 0 , 
            {
                employees,
                advertisements : company.advertising?.map(a => AdvertisingDtm.fromAdvertisingDtm(a)) ?? [],
                subscribers : company.susbcriber?.map(s => CompanySubscriberDtm.fromCompanySubscriberDtm(s)) ?? [],
                former_employees : former,
                // Abonnement entreprise : relève des paiements (pas encore implémentés).
                business_subscription: null
            },
            company.created_at
        );
        dtm.shares = [...employees, ...former].reduce((sum, w) => sum + w.shares, 0);
        dtm.reminders = [...employees, ...former].reduce((sum, w) => sum + w.reminders, 0);
        return dtm;
    }
}