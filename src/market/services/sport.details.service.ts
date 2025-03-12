import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { Client } from 'pg';
import { LoggerService } from 'src/common';
import configuration from 'src/configuration';
import { ActiveSport, SportChange } from 'src/models/activeSport';
import { RedisMultiService } from 'src/redis/redis.multi.service';
import { formatToCustomDateString } from 'src/utlities';
import { CachedKeys } from 'src/utlities/memcachedKeys';


@Injectable()
export class SportService implements OnModuleInit {
  private client: Client;
  constructor(private logger: LoggerService, private configService: ConfigService, private redisMultiService: RedisMultiService) { }

  async onModuleInit() {
    // await this.getActiveOfWhiteLabels();
    //  await this.subscribeDBSportUpdate();
    await this.subscribeQuoteSportUpdate();
  }


  /**
* This function subscribes to a specific Redis topic  it calls the `updateCachedSports`
*  method of the SportService to refresh the cached sports data.
* @returns {Promise<void>} A promise that resolves when the subscription is set up.
*/
  async subscribeQuoteSportUpdate() {
    try {
      await this.redisMultiService.subscribe(configuration.redis.client.clientFrontEndSub,
        CachedKeys.getSportQuoteChangeCacheKey(), async () => {
          const response = (await axios.get(`${this.configService.get('BF_REST_SERVER_URL')}/update-cache/active-sport`));
          if (response) console.log(formatToCustomDateString(new Date()), SportService.name, `active sport updated`);
        }
      )
    } catch (err) {
      this.logger.error(`subscribe Quote Sport Update${err}`, SportService.name);
    }
  }


  async getActiveOfWhiteLabels() {
    try {
      const response = await axios.get(`${this.configService.get('BF_REST_SERVER_URL')}/update-cache/white-labels-active-sport`);
      if (response?.data)
        console.log(formatToCustomDateString(new Date()), SportService.name, `active sport updated  for  white labels`);
    } catch (err) {
      this.logger.error(`update active Of white label ${err}`, SportService.name);
    }

  }

  async subscribeDBSportUpdate() {
    try {
      try {
        this.client = new Client({
          connectionString: process.env.POSTGRES_URL
        });
        await this.client.connect();
        this.client.on('notification', async (data) => {
          console.log("WL active sport status chage", data)
          try {
            const sportChange = JSON.parse(data?.payload) as SportChange;
            if (!sportChange) return;
            const response = await axios.get(`${this.configService.get('API_SERVER_URL')}/v1/api/white_label_active_sport/${sportChange.domain_name}`);

            if (!response?.data?.result || response?.data?.status == "error") {
              this.logger.error(` active sport  update of  white labels ${response?.data?.result} `, SportService.name);
              return;
            } else {
              const wls = (response?.data?.result?.length > 0 ? response?.data?.result[0] : null) as ActiveSport;
              await this.redisMultiService.set(configuration.redis.client.clientFrontEndPub, CachedKeys.getSportIdsCacheWLKey(sportChange.domain_name), 90000000, wls.SPORT_IDS ?? '');
              console.log(formatToCustomDateString(new Date()), SportService.name, `active sport updated  for  white label: ${wls?.DOMAIN_NAME}`);
            }
          } catch (err) {
            this.logger.error(` On active sport  update of  white labels ${err}`, SportService.name);
          }
        });
        await this.client.query('LISTEN wl_supported_sports');

      } catch (err) {
        this.logger.error(` subscribe placebet databse notification : can't connect  to database`, SportService.name);
      }

    } catch (err) {
      this.logger.error(`subscribe DB Sport Update ${err}`, SportService.name);
    }
  }
}
