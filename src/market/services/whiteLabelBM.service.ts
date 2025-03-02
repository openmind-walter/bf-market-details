import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import axios from 'axios';
import { Client } from 'pg';
import { LoggerService } from 'src/common';
import configuration from 'src/configuration';
import { BookmakerWL, BookmakerWLChange, BookmakerWLDto } from 'src/models';
import { RedisMultiService } from 'src/redis/redis.multi.service';
import { formatToCustomDateString, makeUniqueItems } from 'src/utlities';


const BOOKMARKER_REDIS_FIELD = "bookmaker_ids"
@Injectable()
export class WhiteLabelBMService implements OnModuleInit {
  private client: Client;

  constructor(private logger: LoggerService, private configService: ConfigService, private redisMultiService: RedisMultiService) {
    this.removeExpiiredSBMarkets();
   }

  async onModuleInit() {
    // await this.getAllActiveOfWhiteLabelsBM();
    // await this.subscribeDBWLBMUpdate();
  }

  // @Cron('0 * * * *')
  async removeExpiiredSBMarkets() {
    try {
      await this.redisMultiService.deleteExpiredValues(configuration.redis.client.clientFrontEnd, 'sb_');
    } catch (err) {
      if (err.message.includes('WRONGTYPE')) {
        console.error(`Error deleting expired values: Key holding the wrong kind of value`);
      } else {
        console.error(`Error deleting expired values: ${err.message}`);
      }
    }
  }


  async getAllActiveOfWhiteLabelsBM() {
    try {
      const response = await axios.get(`${this.configService.get('API_SERVER_URL')}/v1/api/white_label_active_bookmaker`);
      const activeBookmakerWLs = response?.data?.result as BookmakerWL[]
      if (activeBookmakerWLs) {
        await Promise.all(activeBookmakerWLs.map(WL_BMs => {
          if (WL_BMs) {
            const unique_WL_BMs = {
              domain_name: WL_BMs.DOMAIN_NAME,
              active_bookmakers: makeUniqueItems(WL_BMs.ACTIVE_BOOKMAKERS),
              inactive_bookmakers: makeUniqueItems(WL_BMs.INACTIVE_BOOKMAKERS),
            } as BookmakerWLDto
            return this.redisMultiService.hset(configuration.redis.client.clientFrontEnd,
              WL_BMs.DOMAIN_NAME, BOOKMARKER_REDIS_FIELD, JSON.stringify(unique_WL_BMs));
          }
        }))
        console.log(formatToCustomDateString(new Date()), WhiteLabelBMService.name, `bookmaker ids updated  for  white labels`);
      }

    } catch (err) {
      this.logger.error(`update active Of white label ${err}`, WhiteLabelBMService.name);
    }
  }


  async updateCahedWhiteLabelBookMaker(domain_name: string) {
    try {
      console.log(`${this.configService.get('API_SERVER_URL')}/v1/api/white_label_active_bookmaker/${domain_name}`)
      const response = await axios.get(`${this.configService.get('API_SERVER_URL')}/v1/api/white_label_active_bookmaker/${domain_name}`);
      const WL_BMs = (response?.data?.result?.length ? response?.data?.result[0] : null) as BookmakerWL
      if (WL_BMs) {
        const unique_WL_BMs = {
          domain_name: WL_BMs.DOMAIN_NAME,
          active_bookmakers: makeUniqueItems(WL_BMs.ACTIVE_BOOKMAKERS),
          inactive_bookmakers: makeUniqueItems(WL_BMs.INACTIVE_BOOKMAKERS),
        } as BookmakerWLDto
        await this.redisMultiService.hset(configuration.redis.client.clientFrontEnd,
          WL_BMs.DOMAIN_NAME, BOOKMARKER_REDIS_FIELD, JSON.stringify(unique_WL_BMs));
      }
    } catch (err) {
      this.logger.error(`get  a white label bookMaker ${err}`, WhiteLabelBMService.name);
    }
  }






  async subscribeDBWLBMUpdate() {
    try {
      try {
        this.client = new Client({
          connectionString: process.env.POSTGRES_URL
        });
        await this.client.connect();
        this.client.on('notification', async (data) => {
          console.log("WL active bookmaker status change", data)
          try {
            const bmWLChange = JSON.parse(data?.payload) as BookmakerWLChange;
            console.log("WL active bookmaker status change", bmWLChange);
            if (!bmWLChange) return;
            await this.updateCahedWhiteLabelBookMaker(bmWLChange.domain_name);
          } catch (err) {
            this.logger.error(` On active sport  update of  white labels ${err}`, WhiteLabelBMService.name);
          }
        });
        await this.client.query('LISTEN wl_supported_bookmaker');

      } catch (err) {
        this.logger.error(` subscribe placebet databse notification : can't connect  to database`, WhiteLabelBMService.name);
      }

    } catch (err) {
      this.logger.error(`subscribe DB Sport Update ${err}`, WhiteLabelBMService.name);
    }
  }
}
