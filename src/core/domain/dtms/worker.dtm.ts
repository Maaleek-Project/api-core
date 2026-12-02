import { WorkerModel } from "../models/worker.model";
import { sharesDuring } from "../insights/insights.util";

export class WorkerDtm {
    id : string ;
    civility : string ;
    name : string ;
    surname : string ;
    date : Date;
    number : string;
    email : string;
    status : string;
    country: string;
    job_name : string ;
    company_name : string ;
    /** Entrée dans l'entreprise. */
    joined_at? : Date;
    /** Sortie (si ex-employé). */
    left_at? : Date | null;
    /** Cartes partagées pendant sa présence dans l'entreprise. */
    shares : number = 0;
    /** Relances (prises de contact) faites pendant sa présence dans l'entreprise. */
    reminders : number = 0;
    /** Entreprises précédentes (fiche détaillée uniquement). */
    previous_companies? : { company_id: string; company_name: string; from: Date; to: Date | null }[];

    constructor(id : string, civility : string , name : string , surname : string, 
        date : Date, number : string , email : string , status : string, country : string ,
    job_name : string, company_name : string) {
        this.id = id ;
        this.name= name;
        this.surname = surname ;
        this.civility = civility;
        this.date = date;
        this.number = number;
        this.status = status;
        this.email = email;
        this.country = country;
        this.job_name = job_name;
        this.company_name = company_name;
    }

    /**
     * @param shareDates dates des partages du salarié (toutes entreprises confondues) ;
     *                   seuls ceux réalisés pendant sa présence sont comptés.
     */
    static fromWorkerDtm(worker : WorkerModel, shareDates : Date[] = [], reminderDates : Date[] = []) : WorkerDtm {
        const dtm = WorkerDtm.base(worker);
        dtm.joined_at = worker.created_at;
        dtm.left_at = worker.state === 'out_of_service' ? worker.updated_at ?? null : null;
        if (worker.created_at && worker.updated_at) {
            const period = {
                state: worker.state ?? 'in_office',
                created_at: worker.created_at,
                updated_at: worker.updated_at,
            };
            dtm.shares = sharesDuring(shareDates, period);
            dtm.reminders = sharesDuring(reminderDates, period);
        }
        return dtm;
    }

    private static base(worker : WorkerModel) : WorkerDtm {
        return new WorkerDtm(
            worker.id, 
            worker.account.user.civility, 
            worker.account.user.name , 
            worker.account.user.surname,  
            worker.updated_at!, 
            `+${worker.account.country.code} ${worker.account.user.number}`, 
            worker.account.user.email!, 
            worker.state!, 
            worker.account.country.alias,
            worker.account.user.businessCard?.[0]?.job ?? '',
            worker.company.name
        );
    }
}