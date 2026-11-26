import { AdvertisingViewModel } from "../domain/models/advertising_view.model";

export interface IAdvertisingViewRepo {
    save(view: AdvertisingViewModel): Promise<AdvertisingViewModel>;
    countByAdvertisingId(advertising_id: string): Promise<number>;
    viewedIdsByAccount(account_id: string, advertising_ids: string[]): Promise<Set<string>>;
}
