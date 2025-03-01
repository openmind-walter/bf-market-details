import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import axios from 'axios';
import { Client } from 'pg';
import { LoggerService } from 'src/common/logger.service';
import { BetfairAccountData } from 'src/models/betfairAccountData';
import { Placebet } from 'src/models/placebet';
import { formatToCustomDateString } from 'src/utlities';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { SBType } from 'src/models';

@Injectable()
export class MarketUpdateService implements OnModuleInit, OnModuleDestroy {
  private client: Client;

  async onModuleInit() {
    try {
      console.log('API_SERVER_URL', process.env.API_SERVER_URL);
      await this.checkSBPlacebeMarketDetails();
      await this.checkBFPlacebeMarketDetails();
      this.client = new Client({
        connectionString: process.env.POSTGRES_URL
      });
      await this.client.connect();

      this.client.on('notification', async (msg) => {
        const payloadObject = JSON.parse(msg?.payload) as Placebet;
        if (msg.channel === 'placebet') {
          console.log('========================================================================');
          console.log('DB place bet notification SELECTION: ', payloadObject.SELECTION_ID, ' MARKET_ID: ', payloadObject.MARKET_ID, ' EVENT_ID: ', payloadObject.EVENT_ID)
          this.marketDetailsService.add('save_market_details', { market_id: payloadObject.MARKET_ID, selection_id: payloadObject.SELECTION_ID }, {
            removeOnComplete: true,
            removeOnFail: true,
            attempts: 2
          });
        }

        if (msg.channel == 'sb_placebet') {
          const queueName = payloadObject.BETTING_TYPE == SBType.BOOKMAKER
            ? 'save_market_details_bookmaker'
            : payloadObject.BETTING_TYPE == SBType.FANCY
              ? 'save_market_details_fancy'
              : null;

          if (queueName) {
            try {
              console.log('on SB place bet notification:', JSON.stringify(payloadObject));
              await this.sbMarketDetailsService.add(queueName, { placeBet: payloadObject }, {
                removeOnComplete: true,
                removeOnFail: true,
                attempts: 2,
              });
            } catch (error) {
              console.error(`Failed to add job to queue ${queueName}:`, error);
            }
          } else {
            console.warn('Invalid BETTING_TYPE:', payloadObject.BETTING_TYPE);
          }
        }
      });
      await this.client.query('LISTEN placebet');
      await this.client.query('LISTEN sb_placebet');
    } catch (err) {
      this.logger.error(` subscribe placebet databse notification : can't connect  to database`, MarketUpdateService.name);
      process.exit(1);
    }

  }


  constructor(
    private configService: ConfigService,
    private logger: LoggerService,
    @InjectQueue('market_details') private marketDetailsService: Queue,
    @InjectQueue('sb_market_details') private sbMarketDetailsService: Queue
  ) {
    this.currencyUpdate();
    this.bfAccountBalanceUpdate()
  }



  async onModuleDestroy() {
    await this.client.end();
    console.log('Disconnected from PostgreSQL');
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
        // res?.map(s => console.log(`Bf Account balances ${type} type  updated`, accounts, s?.data));
        console.log(formatToCustomDateString(new Date()), MarketUpdateService.name, `Bf Account balances ${type} type  updated`);
      }
    } catch (error) {
      this.logger.error(` update Account Balances ${error}`, MarketUpdateService.name);
    }
  }

  @Cron('*/1 * * * *')
  private async checkSBPlacebeMarketDetails() {
    try {
      const url = `${process.env.API_SERVER_URL}/v1/api/sb_placebet/pending`
      const response = await axios.get(url);
      if (response.data?.result?.length > 0) {
        const placebets = response.data?.result as Placebet[];
        await Promise.all(placebets.map(async placebet => {
          const queueName = placebet.BETTING_TYPE == SBType.BOOKMAKER
            ? 'save_market_details_bookmaker'
            : placebet.BETTING_TYPE == SBType.FANCY
              ? 'save_market_details_fancy'
              : null;
          if (queueName) {
            try {
              await this.sbMarketDetailsService.add(queueName, { placeBet: placebet }, {
                removeOnComplete: true,
                removeOnFail: true,
                attempts: 2,
              });
            } catch (error) {
              console.error(`Failed to add job to queue ${queueName}:`, error);
            }
          } else {
            console.warn('Invalid BETTING_TYPE:', placebet.BETTING_TYPE);
          }
        }));
      }

    } catch (err) {
      this.logger.error(`checkSBPlacebeMarketDetails ${err}`, MarketUpdateService.name);
    }
  }

  @Cron('*/1 * * * *')
  private async checkBFPlacebeMarketDetails() {
    try {

      const url = `${process.env.API_SERVER_URL}/v1/api/bf_placebet/pending`
      const response = await axios.get(url);
      if (response.data?.result?.length > 0) {
        const placebets = response.data?.result as Placebet[];
        await Promise.all(placebets.map(async placebet => {
          this.marketDetailsService.add('save_market_details', { market_id: placebet.MARKET_ID, selection_id: placebet.SELECTION_ID }, {
            removeOnComplete: true,
            removeOnFail: true,
            attempts: 2
          });
        }));
      }

    } catch (error) {
      this.logger.error(`checkBFPlacebeMarketDetails ${error}`, MarketUpdateService.name);
    }



  }

}


