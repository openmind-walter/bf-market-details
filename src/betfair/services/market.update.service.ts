import { Injectable } from '@nestjs/common';
import { LoggerService } from 'src/common/logger.service';
import { Client } from 'pg';
import { Placebet } from 'src/models/placebet';
import { MarketDetailsService } from './market.details.service';
import { Cron } from '@nestjs/schedule';
import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { formatToCustomDateString } from 'src/utlities';




@Injectable()
export class MarketUpdateService {

  private client: Client;
  constructor(
    private configService: ConfigService,
    private logger: LoggerService,
    private marketDetailsService: MarketDetailsService,
  ) {
    this.currencyUpdate();
    this.updateMarketDetails();
  }





  @Cron(`0 0 */${process.env.CURRENCY_CORN_HOUR ?? 1} * * *`)
  private async currencyUpdate() {
    const currenciesUpdate = (await axios.get(`${this.configService.get('BF_REST_SERVER_URL')}/bf/currencies`))?.data?.data;
    if (currenciesUpdate) {
      const SOURCE = 'betfair'
      await Promise.all((currenciesUpdate?.currencies.map(currency => {
        const data = { CODE: currency.currencyCode, RATE: currency.rate, SOURCE, REFERENCE_CODE: currenciesUpdate?.src_currency }
        return axios.post(`${process.env.API_SERVER_URL}/v1/api/exchange_rate/upsert`, data)
      })))
      console.log(formatToCustomDateString(new Date()), MarketUpdateService.name, `currencies exchange_rate updated for ${currenciesUpdate?.src_currency}`);
    }
  }




  async updateMarketDetails() {
    try {
      await await this.marketDetailsService.checkUpdateFromPlaceBet()
      this.client = new Client({
        connectionString: process.env.POSTGRES_URL
      });
      await this.client.connect();
      this.client.on('notification', async (msg) => {
        const placebet = JSON.parse(msg?.payload) as Placebet;
        console.log('DB place bet notification ', placebet)
        if (placebet)
          await this.marketDetailsService.getCheckMarketDetilsUpdate(placebet.MARKET_ID)
      });
      await this.client.query('LISTEN placebet');

    } catch (err) {
      this.logger.error(` subscribe placebet databse notification : can't connect  to database`, MarketUpdateService.name);
    }

  }

}
