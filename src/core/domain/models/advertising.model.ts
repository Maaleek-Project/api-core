import { AdvertisingType } from "@prisma/client";
import { CompanyModel } from "./company.model";

export interface AdvertisingModel {
    id : string;
    company : CompanyModel;
    type : AdvertisingType;
    title : string;
    description : string;
    is_active? : boolean;
    is_deleted? : boolean;
    link? : string;
    /** Fin de diffusion (publication + 24 h). */
    expires_at? : Date | null;
    /** Validation administrateur : approved | pending | rejected. */
    moderation? : string;
    moderation_note? : string | null;
    created_at? : Date;
    updated_at? : Date;
}
