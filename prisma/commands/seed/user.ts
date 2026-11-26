import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { AuthentificationService } from '../../../src/core/services/authenfication.service';
import { JwtService } from "@nestjs/jwt";

const prisma = new PrismaClient();
const authentificationService = new AuthentificationService(new JwtService());

export default async function UserSeeder() {

    const country = await prisma.country.findUnique({
        where: { alias : 'CI' }
    })

    const entity = await prisma.entity.findUnique({
        where: { code : 'Manager' }
    })

    const users = [
        {
            id: uuidv4(),
            civility: 'Mr',
            name: 'Ofaby',
            surname: 'Oscar',
            number: '0000000000',
            login : 'oscar.maaleek@console.com',
            password : 'Maaleek@2024!'
        },
        {
            id: uuidv4(),
            civility: 'Mr',
            name: 'Kouame',
            surname: 'Fabrice',
            number: '1111111111',
            login : 'fabrice.maaleek@console.com',
            password : 'Maaleek@2024!'
        }
    ]

    for (const user of users) {

        const password = await authentificationService.hashPassword(user.password);

        const saved = await prisma.user.upsert({
            where: { email : user.login },
            update: {},
            create: {
                id : user.id,
                civility : user.civility,
                name: user.name,                
                surname: user.surname,
                number: user.number,
                email: user.login,
            }
        })

        await prisma.account.upsert({
            where: {
                login_country_id : {
                    login : user.login,
                    country_id : country!.id
                }
            },
            update: {},
            create: {
                login: user.login,
                fcm_token : `${user.id}@fcm`,
                password: password,
                user_id: saved.id,
                country_id: country!.id,
                entity_id: entity!.id,
                document_id : uuidv4(),
                status: 'unconnected'
            }
        })

    }

    console.log('🎉 Users seeding done.');
}