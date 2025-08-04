if (process.env.SENTRY_ENABLED === 'true') {
  import('./common/instrument');
}

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
async function bootstrap() {
  const fine=process.env.dev? false:true
  const app = process.env.DEV_ENV ?await NestFactory.create(AppModule):
  await NestFactory.create(AppModule,{});


  app.enableCors();
  await app.listen(process.env.SERVER_PORT);
}
bootstrap();
