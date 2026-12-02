import { MaintenanceMiddleware } from './api/middlewares/maintenance.middleware';
import { MiddlewareConsumer, Module, RequestMethod } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ResourceModule } from './api/controllers/resources/resource.module';
import { AuthentificationModule } from './api/controllers/authentification/authentification.module';
import { AuthMiddleware } from './api/middlewares/auth.middlewares';
import { ManagementModule } from './api/controllers/management/management.module';
import { CustomerController } from './api/controllers/management/customer.controller';
import { CompanyController } from './api/controllers/management/company.controller';
import { CorporateModule } from './api/controllers/corporation/corporation.module';
import { WorkerController } from './api/controllers/corporation/worker.controller';
import { SetupController } from './api/controllers/management/setup.controller';
import { UserModule } from './api/controllers/customer/customer.module';
import { UserController } from './api/controllers/customer/user.controller';
import { MainController } from './api/controllers/customer/main.controller';
import { SettingController } from './api/controllers/corporation/setting.controller';
import { AdvertisingController } from './api/controllers/corporation/advertising.controller';
import { DashboardController } from './api/controllers/corporation/dashboard.controller';
import { AdminDashboardController } from './api/controllers/management/admin_dashboard.controller';
import { AdminConsoleController } from './api/controllers/management/admin_console.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath : process.env.NODE_ENV === 'production' ? '.env' : '.env.development.local',
      isGlobal: true
    }),
    // Tâches planifiées (relances, anniversaires, bilan hebdomadaire).
    ScheduleModule.forRoot(),
    ResourceModule,
    AuthentificationModule,
    ManagementModule,
    CorporateModule,
    UserModule
  ],
  controllers: [],
  providers: [
  ],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    // Mode maintenance : uniquement l'application mobile (pas l'espace entreprise ni la console).
    const appAuthRoutes = ['sign-up', 'initiated', 'sign-in', 'forgot-password', 'reset-password', 'validate-code']
      .map(path => ({ path: `auth/${path}`, method: RequestMethod.POST }));
    consumer
      .apply(MaintenanceMiddleware)
      .forRoutes(...appAuthRoutes, MainController, UserController);

     consumer
      .apply(AuthMiddleware)
      .forRoutes(
        { path: 'auth/(.*)', method: RequestMethod.DELETE },
        CustomerController,
        CompanyController,
        WorkerController,
        SetupController,
        SettingController,
        UserController,
        MainController,
        AdvertisingController,
        DashboardController,
        AdminDashboardController,
        AdminConsoleController,
      );
  }
}
