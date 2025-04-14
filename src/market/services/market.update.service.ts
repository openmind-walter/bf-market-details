import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import axios from 'axios';
import { Pool } from 'pg';
import { LoggerService } from 'src/common/logger.service';
import { BetfairAccountData } from 'src/models/betfairAccountData';
import { Placebet } from 'src/models/placebet';
import { formatToCustomDateString } from 'src/utlities';
import { MarketCatalogue, NavgationConfig, SBType } from 'src/models';
import { MarketDetailsService } from './market.details.service';
import { SbMarketDetailsService } from './sb.market.details.service ';
import { MarketBook, MarketBookStatus } from 'src/models/marketBook';

@Injectable()
export class MarketUpdateService implements OnModuleInit, OnModuleDestroy {


  private pool: Pool;
  async onModuleInit() {
    try {
      await this.checkSBPlacebeMarketDetails();
      await this.checkBFPlacebeMarketDetails();

      this.pool = new Pool({
        connectionString: process.env.POSTGRES_URL,
        max: 1,
        idleTimeoutMillis: 30000, // Close idle clients after 30 seconds
        connectionTimeoutMillis: 2000, // Timeout for acquiring a connection
      });

      const client = await this.pool.connect(); // Get a pooled connection

      client.on('notification', async (msg) => {
        setImmediate(async () => {
          if (!msg?.payload) return;

          try {
            const payloadObject = JSON.parse(msg.payload) as Placebet;
            console.log("+++++++++++++++++++++++++++++++++++++++++++++++++++++++++")
            console.log("place bet notfication", JSON.stringify(payloadObject))
            console.log("=========================================================")
            switch (msg.channel) {
              case 'placebet': {
                console.log('DB place bet notification:', payloadObject.SELECTION_ID, payloadObject.MARKET_ID, payloadObject.EVENT_ID);
                await this.marketDetailsService.getCheckMarketDetilsUpdate({ market_id: payloadObject.MARKET_ID, selection_id: payloadObject.SELECTION_ID })

                break;
              }
              case 'sb_placebet': {
                console.log('DB place bet notification:', payloadObject.SELECTION_ID, payloadObject.MARKET_ID, payloadObject.EVENT_ID);
                if (payloadObject.BETTING_TYPE == SBType.BOOKMAKER)
                  this.sbMarketDetailsService.saveBookMakerMarketDetails(payloadObject)
                else if (payloadObject.BETTING_TYPE == SBType.FANCY)
                  this.sbMarketDetailsService.saveFancyMarketDetails(payloadObject)
                break;
              }

              default:
                console.warn('Unhandled notification channel:', msg.channel);
            }
          } catch (error) {
            console.error(`Failed to process notification: ${msg.channel}`, error);
          }
        });
      });

      client.on('end', () => {
        this.logger.error('PostgreSQL client connection ended. Exiting...', MarketUpdateService.name);
        process.exit(1);
      });

      // Listen to PostgreSQL notifications using a pooled connection
      await Promise.allSettled([
        client.query('LISTEN placebet'),
        client.query('LISTEN sb_placebet')
      ]);


    } catch (err) {
      this.logger.error(`Database Notification Subscribe: Failed to connect to database`, MarketUpdateService.name);
      process.exit(1);
    }
  }


  constructor(
    private configService: ConfigService,
    private logger: LoggerService,
    private marketDetailsService: MarketDetailsService,
    private sbMarketDetailsService: SbMarketDetailsService
  ) {
    this.currencyUpdate();
    this.bfAccountBalanceUpdate()
  }



  async onModuleDestroy() {
    if (this.pool) {
      await this.pool.end();
      console.log('Disconnected from PostgreSQL');
    }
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

  @Cron('*/5 * * * *')
  private async checkSBPlacebeMarketDetails() {
    try {
      const url = `${process.env.API_SERVER_URL}/v1/api/sb_placebet/pending`
      const response = await axios.get(url);
      if (response.data?.result?.length > 0) {
        let placebets = response.data?.result as Placebet[];
        placebets = this.getUniquePlacebets(placebets);
        await Promise.all(placebets.map(async payloadObject => {
          if (payloadObject.BETTING_TYPE == SBType.BOOKMAKER)
            return this.sbMarketDetailsService.saveBookMakerMarketDetails(payloadObject)
          else if (payloadObject.BETTING_TYPE == SBType.FANCY)
            return this.sbMarketDetailsService.saveFancyMarketDetails(payloadObject)
        }));
      }

    } catch (err) {
      this.logger.error(`checkSBPlacebeMarketDetails ${err}`, MarketUpdateService.name);
    }
  }

  @Cron('*/3 * * * *')
  private async checkBFPlacebeMarketDetails() {
    try {
      const url = `${process.env.API_SERVER_URL}/v1/api/bf_placebet/pending`
      const response = await axios.get(url);
      if (response.data?.result?.length > 0) {
        let placebets = response.data?.result as Placebet[];
        placebets = this.getUniquePlacebets(placebets);
        await Promise.all(placebets.map(async payloadObject => {
          await this.marketDetailsService.getCheckMarketDetilsUpdate({ market_id: payloadObject.MARKET_ID, selection_id: payloadObject.SELECTION_ID })
        }));
      }
    } catch (error) {
      this.logger.error(`checkBFPlacebeMarketDetails ${error}`, MarketUpdateService.name);
    }
  }

  private getUniquePlacebets(placebets: Placebet[]): Placebet[] {
    if (!placebets || placebets?.length == 0) return []
    const seen = new Set<string>();

    return placebets?.filter((placebet) => {
      const key = `${placebet.MARKET_ID}-${placebet.EVENT_ID}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }


  @Cron('0 */3 * * *') // Every 3 hours
  private async clearClosedNavgationConfigMarket() {
    try {
      const url = `${process.env.API_SERVER_URL}/v1/api/navigation_list/market`;
      const response = await axios.get(url);

      if (response.data?.result?.length > 0) {
        const navConfigs = response.data.result as NavgationConfig[];
        const uniqueNavConfigs = Array.from(
          new Map(navConfigs.map(item => [item.NAV_ID, item])).values()
        );

        const chunkSize = 10;
        const notFoundIds: string[] = [];

        for (let i = 0; i < uniqueNavConfigs.length; i += chunkSize) {
          const chunk = uniqueNavConfigs.slice(i, i + chunkSize);
          const marketIds = chunk.map(item => item.NAV_ID);
          const marketIdString = marketIds.join(',');

          const marketBookUrl = `${process.env.BF_REST_SERVER_URL}/bf/list-market-book?marketIds=${marketIdString}&bestPricesDepth=1`;

          let marketBookResponse: MarketBook[] = [];

          try {
            const res = await axios.get(marketBookUrl);
            marketBookResponse = res?.data?.data || [];
          } catch (err) {
            this.logger.error(`Failed to fetch market books for IDs: ${marketIdString} for  clearClosedNavgationConfigMarket`, MarketUpdateService.name);
            continue; // Skip this chunk if it fails
          }

          const marketMap = new Map<string, MarketBook>();
          marketBookResponse.forEach(book => marketMap.set(book.marketId, book));

          for (const nav of chunk) {
            const market = marketMap.get(nav.NAV_ID);
            if (market?.status == MarketBookStatus.CLOSED) {
              notFoundIds.push(nav.NAV_ID);
            }
          }

          this.logger.info(`Checked NAV_IDs: ${marketIdString}`, MarketUpdateService.name);
        }

        if (notFoundIds.length > 0) {
          const deleteResponse = await axios.post(
            `${process.env.API_SERVER_URL}/v1/api/navigation_list/delete`,
            { NAV_IDS: notFoundIds.join(',') },
          );

          this.logger.info(
            `Removed CLOSED or missing markets from navigation config. ${deleteResponse?.data} Affected market ids: ${notFoundIds.join(', ')}`,
            MarketUpdateService.name
          );
        } else {
          this.logger.info(`No closed/missing markets found for  clear Closed navgation config market`, MarketUpdateService.name);
        }
      }
    } catch (error) {
      this.logger.error(`clearClosedNavgationConfigMarket failed: ${error}`, MarketUpdateService.name);
    }
  }


}


