import { HttpModule } from '@nestjs/axios';
import { Module, OnModuleInit } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { LoggerService } from '../common/logger.service';
import { MarketDetailsService } from './services/market.details.service';
import { MarketUpdateService } from './services/market.update.service';
import { SportService } from './services/sport.details.service';
import { RedisModule } from 'src/redis/redis.module';
import { BullModule, InjectQueue } from '@nestjs/bull';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { getSanitizedRedisUrl } from 'src/utlities';
import { SbMarketDetailsService } from './services/sb.market.details.service ';
import { WhiteLabelBMService } from './services/whiteLabelBM.service';
import { BFResettlementsService } from './services/bf.resettlements.service';
import { Queue } from 'bull';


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
    ScheduleModule.forRoot(),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        url: getSanitizedRedisUrl(configService.get<string>('REDIS_BE_URL')),
        limiter: {
          max: 1000,
          duration: 60000,
        },
        isGlobal: true,
      }),
      inject: [ConfigService],
    }),
    BullModule.registerQueue(
      {
        name: 'market_details',
        defaultJobOptions: {
          removeOnComplete: true,
          removeOnFail: true,
        },
        limiter: {
          max: 1000,
          duration: 60000,
        },
      },
      {
        name: 'sb_market_details',
        defaultJobOptions: {
          removeOnComplete: true,
          removeOnFail: true,
        },
        limiter: {
          max: 1000,
          duration: 60000,
        },
      },
    ),
  ],
})
export class MarketModule implements OnModuleInit {
  constructor(
    @InjectQueue('market_details') private readonly marketDetailsQueue: Queue,
    @InjectQueue('sb_market_details') private readonly sbMarketDetailsQueue: Queue,
  ) {}

  async onModuleInit() {
    await this.marketDetailsQueue.clean(0, 'completed'); 
    await this.marketDetailsQueue.clean(0, 'failed'); 
    await this.sbMarketDetailsQueue.clean(0, 'completed');
    await this.sbMarketDetailsQueue.clean(0, 'failed');
  }
}
