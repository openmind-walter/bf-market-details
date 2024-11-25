import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { MarketModule } from './market/market.module';





@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), MarketModule],
  controllers: [
    AppController]
})
export class AppModule { }
