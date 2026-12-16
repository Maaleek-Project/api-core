import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { HandleValidationBodyRequest } from './validators/body-request.validator';
import { langOf, translateBody } from './core/i18n/translate';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(new ValidationPipe({
    transform: true,
    forbidNonWhitelisted: true,
    exceptionFactory: (errors) => {
      return new HandleValidationBodyRequest(errors);
    },
  }));

  app.enableCors();

  // Application en anglais (en-tête Accept-Language) : toasts et notifications traduits.
  app.use((req: any, res: any, next: () => void) => {
    const lang = langOf(req.headers['accept-language']);
    if (lang === 'en') {
      const json = res.json.bind(res);
      res.json = (body: unknown) => json(translateBody(body, lang));
    }
    next();
  });

  await app.listen(8080, '0.0.0.0');
}
bootstrap();
