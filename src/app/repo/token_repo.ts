import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { TOKEN_TYPE, TokenModel } from "src/core/domain/models/token.model";
import { ITokenRepo } from "src/core/interfaces/i_token_repo";
import { PrismaService } from "src/prisma.service";

@Injectable()
export class TokenRepo implements ITokenRepo {

    constructor(
        private readonly prisma: PrismaService,
    ) {}

    async findByToken(key: string): Promise<TokenModel | null> {
        const token = await this.prisma.token.findUnique({
            where: { token: key },
        });
        return token ? this.toTokenModel(token) : null;
    }

    async save(token: TokenModel, tx?: Prisma.TransactionClient): Promise<TokenModel> {
        const client = tx ?? this.prisma;
        const saved = await client.token.upsert({
            where: { account_id_type: { account_id: token.account_id, type: token.type } },
            update: this.toDatabase(token),
            create: this.toDatabase(token)
        });
        return this.toTokenModel(saved);
    }

    /** Ferme la session d'un type donné (par défaut : l'application mobile). */
    async remove(account_id: string, type: string = TOKEN_TYPE.app, tx?: Prisma.TransactionClient): Promise<void> {
        const client = tx ?? this.prisma;
        await client.token.deleteMany({ where: { account_id, type } });
    }

    private toTokenModel(token: any): TokenModel {
        return {
            id: token.id,
            token: token.token,
            type: token.type,
            account_id: token.account_id,
            expired_at: token.expired_at,
            created_at: token.created_at,
        };
    }

    private toDatabase(token: TokenModel): any {
        return {
            id: token.id,
            token: token.token,
            type: token.type,
            account_id: token.account_id,
            expired_at: token.expired_at,
        };
    }
}
