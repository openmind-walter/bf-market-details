import { Injectable } from '@nestjs/common';
import { LoggerService } from 'src/common/logger.service';
import { MarketDetailsService } from './market.details.service';
import { Cron } from '@nestjs/schedule';
import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { formatToCustomDateString } from 'src/utlities';
import { BetfairAccountData } from 'src/models/betfairAccountData';
@Injectable()
export class MarketUpdateService {

  constructor(
    private configService: ConfigService,
    private logger: LoggerService,
    private marketDetailsService: MarketDetailsService,
  ) {
    this.naviagationCacheUpdate()
    this.marketCacheUpdate()
    this.currencyUpdate();
    this.updateMarketDetails();
    this.bfAccountBalanceUpdate()
  }






  @Cron(`0 0 */${process.env.CURRENCY_CORN_HOUR ?? 1} * * *`)
  private async currencyUpdate() {
    try {
      const currenciesUpdate = (await axios.get(`${this.configService.get('BF_REST_SERVER_URL')}/bf/currencies`))?.data?.data;
      if (currenciesUpdate) {
        const SOURCE = 'betfair';
        const postPromises = currenciesUpdate.flatMap(cur =>
          cur?.currencies.map(currency => {
            const data = {
              CODE: currency.currencyCode,
              RATE: currency.rate,
              SOURCE,
              REFERENCE_CODE: cur?.src_currency
            };

            // Return a promise for the axios post request
            return axios.post(`${process.env.API_SERVER_URL}/v1/api/exchange_rate/upsert`, data);
          })
        );
        await Promise.all(postPromises);

        console.log(formatToCustomDateString(new Date()), MarketUpdateService.name, `Currencies exchange_rate updated successfully.`);
      }
    } catch (err) {
      this.logger.error(`Failed to update currency: ${err.message}`, MarketUpdateService.name);
    }
  }



  @Cron(`*/${process.env.MARKET_CORN_MINUTE ?? 1} * * * *`)
  async updateMarketDetails() {
    try {
      await this.marketDetailsService.checkUpdateFromPlaceBet()
    } catch (err) {
      this.logger.error(` update Market details`, MarketUpdateService.name);
    }
  }





  @Cron(`0 0 */${process.env.BALANCE_CORN_HOUR ?? 24} * * *`)
  private async bfAccountBalanceUpdate() {
    try {
      const quoteUrl = `${this.configService.get('BF_REST_SERVER_URL')}/account/funds-quote-type`
      const bfUrl = `${this.configService.get('BF_REST_SERVER_URL')}/account/funds-bf-type`
      const updateUrl = `${process.env.API_SERVER_URL}/v1/api/bf_account/update_blance`

      const quoteAccounts = (await axios.get(quoteUrl))?.data?.data as BetfairAccountData[];
      await this.updateAccountBalances(quoteAccounts, updateUrl, 'quote');

      const bfAccounts = (await axios.get(bfUrl))?.data?.data as BetfairAccountData[];
      await this.updateAccountBalances(bfAccounts, updateUrl, 'bf');

    } catch (err) {
      this.logger.error(` bf AccountBalance Update`, MarketUpdateService.name);
    }
  }


  private async updateAccountBalances(accounts: BetfairAccountData[], url: string, type) {
    try {
      if (accounts?.length > 0) {
        const res = await Promise.all(
          accounts.map(account => {
            const data = {
              AVAILABLE_TO_BET_BALANCE: account.balance.availableToBetBalance,
              EXPOSURE: account.balance.exposure,
              USERNAME: account.bf_username,
            };
            return axios.post(url, data);
          })
        );
        console.log(formatToCustomDateString(new Date()), MarketUpdateService.name, `Bf Account balances ${type} type  updated`);
      }
    } catch (error) {
      this.logger.error(` update Account Balances ${error}`, MarketUpdateService.name);
    }
  }



  @Cron("0 */5 * * * *")
  private async marketCacheUpdate() {
    try {
      await axios.get(`${this.configService.get('BF_REST_SERVER_URL')}/update-cache/market`);
      console.log(formatToCustomDateString(new Date()), MarketUpdateService.name, `Market cache updated `);
    }
    catch (err) {
      this.logger.error(`Market Cache Update `, MarketUpdateService.name);
    }
  }



  @Cron('0 0-23/1 * * *')
  private async naviagationCacheUpdate() {
    try {
      await axios.get(`${this.configService.get('BF_REST_SERVER_URL')}/update-cache/naviagation`);
      console.log(formatToCustomDateString(new Date()), MarketUpdateService.name, `Naviagation cache updated `);
    }
    catch (err) {
      this.logger.error(`Naviagation Cache Update `, MarketUpdateService.name);
    }
  }



}
