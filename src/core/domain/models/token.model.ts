/** Types de session : application mobile, et espace entreprise (web). */
export const TOKEN_TYPE = {
    app: 'to_connect',
    business: 'business',
} as const;

export interface TokenModel {
    id : string;
    token : string;
    type : string;
    account_id : string;
    expired_at : Date;
    created_at? : Date;   
}