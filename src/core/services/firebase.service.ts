import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { PrismaService } from 'src/prisma.service';
import { translate } from 'src/core/i18n/translate';
import * as admin from 'firebase-admin';
import { google } from 'googleapis';

@Injectable()
export class FirebaseService implements OnModuleInit {

  private readonly logger = new Logger(FirebaseService.name);
  private database: admin.firestore.Firestore;
  private readonly MESSAGING_SCOPE: string = process.env.MESSAGING_SCOPE as string;

  constructor(@Optional() private readonly prisma?: PrismaService) {}

  onModuleInit() {
    if (!admin.apps.length)
    {
        admin.initializeApp({
        credential: admin.credential.cert(
            {
                projectId : process.env.FIREBASE_PROJECT_ID,
                clientEmail : process.env.FIREBASE_CLIENT_EMAIL,
                privateKey : process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')
            }
        ),
        });
    }
    
    this.database = admin.firestore();
  }

   

    async getAccessToken(): Promise<string | null> {
        const auth = new google.auth.JWT({
            email: process.env.FIREBASE_CLIENT_EMAIL,
            key:  process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
            scopes: [this.MESSAGING_SCOPE],
        })
        return new Promise((resolve, reject) => {
            auth.authorize(function (err, tokens) {
                if(tokens)
                {
                  resolve(tokens.access_token!);
                }
                reject(err);
            })
        })
    }

    /** Langue du destinataire (compte rattaché au jeton FCM). */
    private async languageOf(deviceToken: string): Promise<'fr' | 'en'> {
        try {
            const account = await this.prisma?.account.findUnique({ where: { fcm_token: deviceToken }, select: { language: true } });
            return account?.language === 'en' ? 'en' : 'fr';
        } catch {
            return 'fr';
        }
    }

    /**
     * Notification push affichée par le système, même application fermée :
     * priorité haute + canal Android « push_notification » (son, bandeau).
     * Le tap ouvre l'application sur l'écran indiqué par `route`.
     */
    async toPush(deviceToken: string, title: string, body: string, route = 'notifications'): Promise<any> {
        // Pas de jeton réel (compte créé depuis la console, jamais connecté sur un téléphone).
        if (!deviceToken || /@fcm(\.com)?$/.test(deviceToken)) return null;
        const accessToken = await this.getAccessToken().catch(e => {
            this.logger.warn(`Push non envoyé : authentification Google impossible (${(e as Error)?.message ?? e}).`);
            return null;
        });
        if (accessToken) {
            const lang = await this.languageOf(deviceToken);
            const t = translate(title, lang);
            const b = translate(body, lang);
            const payload = {
                message: {
                    token: deviceToken,
                    notification: { title: t, body: b },
                    data: { route, click_action: 'FLUTTER_NOTIFICATION_CLICK' },
                    android: {
                        priority: 'HIGH',
                        notification: { channel_id: 'push_notification', sound: 'default', default_vibrate_timings: true },
                    },
                    apns: { payload: { aps: { sound: 'default', badge: 1 } } },
                }
            }
            const response = await fetch(process.env.PUSH_NOTIFICATION_URL!, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${accessToken}`
                },
                body: JSON.stringify(payload)
            });
            const json = await response.json().catch(() => null);
            if (!response.ok) {
                const code = json?.error?.details?.find((d: any) => d?.errorCode)?.errorCode ?? json?.error?.status;
                this.logger.warn(`Push refusé (HTTP ${response.status} ${code ?? ''}) : ${json?.error?.message ?? ''}`);
                // Application désinstallée ou jeton périmé : on le détache pour ne plus le viser.
                if (code === 'UNREGISTERED' || (response.status === 400 && /registration token/i.test(json?.error?.message ?? ''))) {
                    const holder = await this.prisma?.account.findUnique({ where: { fcm_token: deviceToken }, select: { id: true } }).catch(() => null);
                    if (holder) await this.prisma?.account.update({ where: { id: holder.id }, data: { fcm_token: `${holder.id}@fcm` } }).catch(() => undefined);
                }
                return null;
            }
            return json;
        }
        this.logger.warn('Push non envoyé : jeton d\'accès Google indisponible (FIREBASE_* / MESSAGING_SCOPE).');
        return null;
    }

    async toSave(collection : string, data : any) : Promise<any> {
        return await this.database.collection(collection).add(data).then(function(docRef) {
            return docRef.id
        }).catch(function(error) {
            return null;
        });
    }

    /** Supprime les documents dont `field` vaut `value` (chemins imbriqués acceptés : « exchange.exchange_id »). */
    async deleteWhere(collection : string, field : string, value : unknown) : Promise<number> {
        try {
            const snap = await this.database.collection(collection).where(field, '==', value).get();
            await Promise.all(snap.docs.map(d => d.ref.delete()));
            return snap.size;
        } catch (e) {
            return 0;
        }
    }

    /** Incrémente (ou décrémente) des compteurs numériques d'un document, sans relecture. */
    async increment(collection : string, id : string, deltas : Record<string, number>) : Promise<void> {
        const data: Record<string, admin.firestore.FieldValue> = {};
        for (const [k, v] of Object.entries(deltas)) if (v) data[k] = admin.firestore.FieldValue.increment(v);
        if (!Object.keys(data).length) return;
        await this.database.collection(collection).doc(id).update(data).catch(() => null);
    }

    async toDelete(collection : string, id : string) : Promise<any> {
        return await this.database.collection(collection).doc(id).delete().then(function(docRef) {
            return docRef;
        }).catch(function(error) {
            return null;
        });
    }

    async update(collection : string, id : string, data : any) : Promise<any> {
        return await this.database.collection(collection).doc(id).update(data).then(function(docRef) {
            return docRef;
        }).catch(function(error) {
            return null;
        });
    }

    /** Lecture groupée (getAll, par paquets de 100). Les documents absents sont ignorés. */
    async getMany(collection : string, ids : string[]) : Promise<Map<string, any>> {
        const result = new Map<string, any>();
        const unique = [...new Set(ids.filter(Boolean))];
        for (let i = 0; i < unique.length; i += 100) {
            const refs = unique.slice(i, i + 100).map(id => this.database.collection(collection).doc(id));
            try {
                const docs = await this.database.getAll(...refs);
                for (const doc of docs) if (doc.exists) result.set(doc.id, doc.data());
            } catch (e) {
                // Firestore indisponible : on renvoie ce qui a pu être lu.
            }
        }
        return result;
    }

    async get(collection : string, id : string) : Promise<any> {
        return await this.database.collection(collection).doc(id).get().then(function(doc) {
            if (doc.exists) {
                return doc.data();
            } else {
                return null;
            }
        }).catch(function(error) {
            return null;
        });
    }

}