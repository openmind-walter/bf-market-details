import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { LoggerService } from 'src/common';
import { BetStatus, BFBetResult } from 'src/models';
import { BFBetSettledLookback, Resettlements } from 'src/models/bfBetSettledLookback';
import { GetSettledOrder, SettledOrder } from 'src/models/settledOrder';
import { groupByBFAccount } from 'src/utlities';
import { Cron } from '@nestjs/schedule';



@Injectable()
export class BFResettlementsService implements OnModuleInit {


  constructor(private logger: LoggerService, private configService: ConfigService) { }
  async onModuleInit() {
    await this.checkResettlements();
  }


  @Cron(`0 0 */${process.env.BF_RESETTLEMENT_CORN_HOUR ?? 1} * * *`)
  async checkResettlements() {
    try {
      const PROVIDER = 'BF'
      const bets = await this.getBfsettledPlaceBetLookBack();
      if (bets.length > 0) {
        const betsByBFAccount = groupByBFAccount(bets);

        for (const [bfUsername, accountBets] of Object.entries(betsByBFAccount)) {
          try {
            const betIds = accountBets.map(bet => bet.BF_BET_ID).join(',');
            const customerOrderRefs = accountBets.map(bet => bet.ID).join(',');
            const betStatus = BetStatus.SETTLED;

            const settledPlaceBets = await this.getSettledPlaceBets({
              betIds,
              customerOrderRefs,
              bf_username: bfUsername,
              betStatus
            });
            for (const settledBet of settledPlaceBets) {
              try {
                const originalBet = accountBets.find(bet => bet.BF_BET_ID == settledBet.betId);

                if (originalBet && settledBet.betOutcome != originalBet.RESULT) {

                  await this.createResettlements({
                    MARKET_ID: originalBet.MARKET_ID,
                    SELECTION_ID: settledBet.selectionId,
                    RESULT: originalBet.RESULT,
                    NEW_RESULT: settledBet.betOutcome ,
                    PROVIDER
                  });

                  this.logger.info(
                    `Resettlement created for BF_BET_ID: ${originalBet.BF_BET_ID},  
                       marketId: ${originalBet?.MARKET_ID},
                       selectionID:${originalBet?.SELECTION_ID},
                      result: ${originalBet?.RESULT},
                     new result: ${settledBet?.betOutcome}`,
                    BFResettlementsService.name
                  );
                }
              } catch (err) {
                this.logger.error(
                  `Error processing settled bet ${settledBet.betId}: ${err.message}`,
                  BFResettlementsService.name
                );
              }
            }
          } catch (err) {
            this.logger.error(
              `Error processing bets for BF_ACCOUNT: ${bfUsername}, ${err.message}`,
              BFResettlementsService.name
            );
          }
        }
      }
    } catch (err) {
      this.logger.error(`Error in checkResettlements: ${err.message}`, BFResettlementsService.name);
    }
  }


  async getSettledPlaceBets({ betIds, customerOrderRefs, bf_username, betStatus }: SettledOrder) {
    try {
      const url = `${this.configService.get('BF_REST_SERVER_URL')}/bf/settled-order`
      const params = { betIds, customerOrderRefs, bf_username, betStatus };
      const response = await axios.get(url, { params });
      const bfBetSettled = response.data?.data as GetSettledOrder[]
      return bfBetSettled?.length > 0 ? bfBetSettled : []
    } catch (err) {
      this.logger.error(`get Bf settled place bet look back ${err}`, BFResettlementsService.name);
      return []
    }
  }


  async getBfsettledPlaceBetLookBack() {
    try {
      const response =
        await axios.get(`${this.configService.get('API_SERVER_URL')}/v1/api/bf_placebet/settled_lookback/${this.configService.get('BF_RESETTLEMENT_LOOKBACK_DAYS') ?? 7}`);
      const bfBetSettledLookbacks = response?.data?.result as BFBetSettledLookback[]
      return bfBetSettledLookbacks?.length > 0 ? bfBetSettledLookbacks : []
    } catch (err) {
      this.logger.error(`get Bf settled place bet look back ${err}`, BFResettlementsService.name);
      return []
    }
  }


  async createResettlements(resettlements: Resettlements) {
    try {
      const response = await axios.post(`${this.configService.get('API_SERVER_URL')}/v1/api/resettlements`, resettlements);
      console.log('create Resettlements', response?.data?.result)

    } catch (err) {
      this.logger.error(` create resettlements( ${err}`, BFResettlementsService.name);
    }
  }


}
