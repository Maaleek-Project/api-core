import { AccountDtm } from "./account.dtm";

export class CustomerDtm {
    id : string;
    civility : string;
    name : string;
    surname : string;
    number : string;
    email :string;
    /** Forfait de la carte. Pas de date d'expiration tant que les paiements ne sont pas en place. */
    subscription : {
        libelle : string ,
        color : string,
        expired_at : string | null
    } | null;
    membership : {
        company_name : string , 
        job_name : string
     } | null ;
    /** Partages restants (stock Firestore de l'app) ; null si le suivi n'existe pas encore. */
    remaining_point : number | null;
    is_locked : boolean ;
    /** Date de création du compte. */
    created_at : Date | null = null;
    histories : {
        id : string ;
        status : string;
        created_at : string;
        movement : string;
        person : {
            username : string ;
            number : string;
            company_name : string ;
        }
    }[];

    constructor(id : string, civility : string, name : string, surname : string, number : string,
        email :string,
        subscription : {
        libelle : string ,
        color : string,
        expired_at : string | null
    } | null,
    membership : {
        company_name : string ,
        job_name : string
    } | null ,
    remaining_point : number | null ,
    is_locked : boolean = false,
    histories : {
        id : string ,
        status : string,
        created_at : string,
        movement : string,
        person : {
            username : string ,
            number : string,
            company_name : string ,
        }
    }[]
    ) {
        this.id = id;
        this.civility = civility;
        this.name = name;
        this.surname = surname;
        this.number = number;
        this.subscription = subscription;
        this.membership = membership;
        this.remaining_point = remaining_point;
        this.email = email;
        this.is_locked = is_locked;
        this.histories = histories;
    }

    /** @param remainingPoint stock de partages lu dans Firestore (business_card_trackings). */
    static fromCustomerDtm(customer: AccountDtm, remainingPoint: number | null = null): CustomerDtm {
        const dtm = CustomerDtm.build(customer, remainingPoint);
        dtm.created_at = customer.created_at ?? null;
        return dtm;
    }

    private static build(customer: AccountDtm, remainingPoint: number | null): CustomerDtm {
        const offer = customer.user.card?.offer;
        

        return new CustomerDtm(
            customer.id, 
            customer.user.civility, 
            customer.user.name, 
            customer.user.surname, 
            `+${customer.country.code} ${customer.user.number}`,
            customer.user.email!,
            offer ? { libelle : offer.libelle, color : offer.badge_color, expired_at : null } : null,
            customer.worker ? {
                company_name : customer.worker.company_name,
                job_name : customer.worker.job_name
            } : null,
            remainingPoint,
            customer.locked || false,
            customer.sender ? customer.sender.map((exchangeRequest : any) => {

                const mvt = exchangeRequest.sender_id === customer.id ? 'outgoing' : 'incoming';

                const person = exchangeRequest.sender_id === customer.id
                    ? exchangeRequest.recipient
                    : exchangeRequest.sender;

                return {
                    id : exchangeRequest.id,
                    status : exchangeRequest.status,
                    created_at : exchangeRequest.created_at,
                    movement : mvt,
                    person : {
                        username : `${person.user.name} ${person.user.surname}`,
                        number : `+${person.country.code} ${person.user.number}`,
                        company_name : person.worker && person.worker.length > 0 ? person.worker[0].company.name : ''
                    }
                }
            }) : []
        );
    }
}