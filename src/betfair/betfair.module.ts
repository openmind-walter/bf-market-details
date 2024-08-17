import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { LoggerService} from "../common/logger.service"
import { MarketDetailsService } from './services/market.details.service';
import { MarketUpdateService } from './services/market.update.service';

@Module({
  providers: [
    LoggerService,
    MarketUpdateService,
    MarketDetailsService],
  imports: [
    HttpModule, 
    ScheduleModule.forRoot()]
})
export class BetfairModule { }
