import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';
import { setupDocs } from './common/docs/setup-docs.js';
import { AllExceptionsFilter } from './common/filters/http-exception.filter.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });

  app.useGlobalFilters(new AllExceptionsFilter()); // সব HTTP route-এর জন্য global exception filter register
  setupDocs(app); // Scalar at /docs, Swagger UI at /swagger
  await app.listen(process.env.PORT ?? 3001);
}
await bootstrap();
