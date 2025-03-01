import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { LoggerService } from '../common/logger.service';
import { MarketDetailsService } from './services/market.details.service';
import { MarketUpdateService } from './services/market.update.service';
import { SportService } from './services/sport.details.service';
import { RedisModule } from 'src/redis/redis.module';
import { SbMarketDetailsService } from './services/sb.market.details.service ';
import { WhiteLabelBMService } from './services/whiteLabelBM.service';
import { BFResettlementsService } from './services/bf.resettlements.service';



@Module({
  providers: [
    LoggerService,
    MarketUpdateService,
    MarketDetailsService,
    SbMarketDetailsService,
    SportService,
    WhiteLabelBMService,
    BFResettlementsService
  ],
  imports: [
    HttpModule,
    RedisModule,
    ScheduleModule.forRoot()
  ],
})
export class MarketModule { }
