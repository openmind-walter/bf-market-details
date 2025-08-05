import axios from 'axios';
import { LoggerService } from 'src/common/logger.service';
import { formatString } from 'src/utlities';
import { MarketDetailsDTO } from '../dto/MarketDetails.dto';
import { MarketSelection, SelectionDetails } from 'src/models/selectionDetails';
import { ConfigService } from '@nestjs/config';
import { BookmakerMarket, BookmakerRunner } from 'src/models/bookmaker.market';
import { Placebet } from 'src/models/placebet';
import { RedisMultiService } from 'src/redis/redis.multi.service';
import { CachedKeys } from 'src/utlities/memcachedKeys';
import configuration from 'src/configuration';
import { FancyMarket, FancyMarketRunner } from 'src/models/fancy.market';
import { Injectable } from '@nestjs/common';



@Injectable()
export class SbMarketDetailsService {
  constructor(private logger: LoggerService,
    private configService: ConfigService,
    private redisMultiService: RedisMultiService
  ) {
  }



  private async getMarketDetails(market_id, event_id) {
    try {
      return (await axios.get(`${process.env.API_SERVER_URL}/v1/api/market_details/byEvent/${event_id?.toString()}/${market_id}`))?.data?.result[0];
    }
    catch (error) {
      this.logger.error(
        `get market details : ${error}`,
        SbMarketDetailsService.name,
      );
    }
  }


  private async getSelectionDetails(SELECTION_IDS) {
    try {
      return (await axios.post(`${process.env.API_SERVER_URL}/v1/api/selection_details/bySelections`, { SELECTION_IDS }))?.data?.result as { ID, SELECTION_NAME, EXTERNAL_SELECTION_ID }[];
    }
    catch (error) {
      this.logger.error(
        `get Selection details ${SELECTION_IDS} : ${error}`,
        SbMarketDetailsService.name,
      );
    }
  }

  private async getMarketSelectionDetails(market_details_id) {
    try {
      return (await axios.get(`${process.env.API_SERVER_URL}/v1/api/market_selection/by_market_details/${market_details_id}`))?.data?.result as MarketSelection[]
    }
    catch (error) {
      this.logger.error(
        `get  market Selection details ${market_details_id} : ${error}`,
        SbMarketDetailsService.name,
      );
    }
  }




  async saveBookMakerMarketDetails(placebet: Placebet) {
    try {

      if (!placebet) {
        console.error("on save bookmaker save_market_details place bet  not  found")
        return
      }
      const { MARKET_ID, EVENT_ID, SPORT_ID, SERVICE_ID, PROVIDER_ID } = placebet;
      const marketDetails = await this.getMarketDetails(MARKET_ID, EVENT_ID);

      const bookmakerMarket = await this.getBookMaker(EVENT_ID, SERVICE_ID, PROVIDER_ID, MARKET_ID);
      if (bookmakerMarket) {
        await this.addMakerMarketDetails(bookmakerMarket, SPORT_ID, "BOOKMAKER", marketDetails?.ID);
      }
      else {
        console.log("Bookmarker not found", ' market id: ', JSON.stringify(placebet));
        return;
      }

    } catch (error) {
      console.log(error)
      this.logger.error(
        `create market details bookmaker : ${error}`,
        SbMarketDetailsService.name,
      );
    }
  }


  private async getBookMaker(eventId, serviceId, providerId, marketId) {
    try {
      const { dragonflyClient, sbHashKey, mnHashKey } = configuration
      const field = CachedKeys.getBookMakerHashField(eventId, serviceId, providerId, marketId);
      const key = providerId == '4' ? mnHashKey : sbHashKey;
      const bookMakerMarketHash = await this.redisMultiService.hGet(dragonflyClient, key, field);
      return (bookMakerMarketHash ? JSON.parse(bookMakerMarketHash) : null) as BookmakerMarket
    }
    catch (error) {
      this.logger.error(`Get book maker  : ${error.message}`, SbMarketDetailsService.name);
    }
  }




  private async addMakerMarketDetails(market: BookmakerMarket | FancyMarket, eventTypeId, type: "BOOKMAKER" | "FANCY", marketDeatailID?): Promise<MarketDetailsDTO> {
    try {
      let marketDeatailsId = marketDeatailID;
      if (!marketDeatailsId) {
        const externalMarketId = `${market.marketId}`;
        const eventId = market.eventId;
        const marketStartTime = new Date()
        const marketTypeName = (market as BookmakerMarket)?.type ?? 'RUNS';
        const marketType = await this.createOrGetMarketType(marketTypeName);
        console.log("market type", marketTypeName, marketType?.ID)
        if (!marketType) return null
        const market_type_id = marketType?.ID;
        let marketDetails = new MarketDetailsDTO();
        marketDetails.SPORT_ID = Number(eventTypeId);
        marketDetails.EVENT_ID = eventId;
        let eventIds = null;
        let parentEventName = ''
        const marketName = (market as BookmakerMarket)?.name ?? 'Runs';
        marketDetails.PARENT_EVENTS_IDS = eventIds;
        marketDetails.EXTERNAL_MARKET_ID = externalMarketId;
        marketDetails.MARKET_NAME = formatString(marketName);
        marketDetails.MARKET_START_TIME = new Date(marketStartTime);
        marketDetails.EVENT_NAME = formatString(market?.eventName);
        marketDetails.PARENT_EVENT_NAME = formatString(parentEventName);
        marketDetails.COMPETITION_NAME = formatString(market.competition?.name);
        marketDetails.RACE_NAME = '';
        marketDetails.VENUE = '';
        marketDetails.MARKET_BETTING_TYPE = type == 'BOOKMAKER' ? 0 : 1;
        marketDetails.MARKET_TYPE_ID = market_type_id;
        marketDetails.MARKET_STATUS = 0;
           console.log(`saveMaketDetsils`, marketDetails);
        const saveMaketDetsils = await axios.post(`${process.env.API_SERVER_URL}/v1/api/market_details`, marketDetails);
     
        marketDeatailsId = saveMaketDetsils?.data?.result[0]?.INSERT_MARKET_DETAILS;
        if (saveMaketDetsils?.data?.status != 'error')
          console.log(`${type} Market Deatils saved to DB`, externalMarketId, eventId);
        else {
          console.error(saveMaketDetsils?.data?.result, JSON.stringify(marketDetails));
          this.logger.error(
            `Error unable to create SB MarketDetails `,
            SbMarketDetailsService.name,
          );
        }
      }
      if (market?.runners?.length == 0) return;
      const runnerIds = market?.runners.map(runner => runner.selectionId).join(',');
      const selections = await this.getSelectionDetails(runnerIds);
      if (marketDeatailsId) {
        const marketSelections = await this.getMarketSelectionDetails(marketDeatailsId);
        for (let i = 0; i < market?.runners?.length; i++) {
          const runner = market?.runners[i]
          if (runner) {
            let selectionId = null;
            const isSelectionExists = selections.find(selection => selection?.EXTERNAL_SELECTION_ID == runner?.selectionId)
            if (!isSelectionExists) {
              let selectionDetails: SelectionDetails = new SelectionDetails();
              selectionDetails.EXTERNAL_SELECTION_ID = runner?.selectionId;
              selectionDetails.SELECTION_NAME = runner?.runnerName;
              const saveSelection = await axios.post(`${process.env.API_SERVER_URL}/v1/api/selection_details`, selectionDetails);
              selectionId = saveSelection?.data?.result[0]?.INSERT_SELECTION_DETAILS;
              if (!selectionId)
                console.error('Error in creating selection. ', market.marketId, saveSelection?.data)
            } else selectionId = isSelectionExists?.ID;

            if (selectionId) {
              if (!marketSelections?.find(ms => ms.SELECTION_DETAILS_ID == selectionId)) {
                let marketSelection: MarketSelection = new MarketSelection()
                marketSelection.SELECTION_DETAILS_ID = selectionId
                marketSelection.HANDICAP = 0;
                marketSelection.SORT_PRIORITY =  ((runner as BookmakerRunner ).sort ??  (runner as FancyMarketRunner ).priority) ?? 0;
                marketSelection.MARKET_DETAILS_ID = marketDeatailsId
                await axios.post(`${process.env.API_SERVER_URL}/v1/api/market_selection`, marketSelection);
              }
            } else
              console.error(`on save market selection ${type} market , selection id  not found `);
          }
          else
            console.error(`on save selection ${type} market , selection  not found form marketCatloge`)

        }
      }
    }
    catch (error) {
      this.logger.error(
        `add Market Details  for ${type} market : ${error}`,
        SbMarketDetailsService.name,
      );

    }

  }



  async saveFancyMarketDetails(placebet: Placebet) {
    try {
      if (!placebet) {
        console.error("on save bookmaker save_market_details place bet not  founs")
        return
      }
      const { MARKET_ID, EVENT_ID, SPORT_ID, SERVICE_ID, PROVIDER_ID } = placebet
      const marketDetails = await this.getMarketDetails(MARKET_ID, EVENT_ID);
      const FancyMarket = await this.getFancyMarket(EVENT_ID, SERVICE_ID, PROVIDER_ID);
      if (FancyMarket) {
        await this.addMakerMarketDetails(FancyMarket, SPORT_ID, "FANCY", marketDetails?.ID);
      }
      else {
        console.error("Fancy not found", ' market id: ', MARKET_ID, 'event id', EVENT_ID, 'sport id', SPORT_ID);
        return;
      }

    } catch (error) {
      console.log(error)
      this.logger.error(
        `create market details for fancy : ${error}`,
        SbMarketDetailsService.name,
      );
    }
  }



  private async getFancyMarket(eventId: string, serviceId, providerId) {
    try {
      const { dragonflyClient, sbHashKey } = configuration
      const field = CachedKeys.getFancyStoreHashField(eventId, serviceId, providerId);
      const bookMakerMarketHash = await this.redisMultiService.hGet(dragonflyClient, sbHashKey, field);
      return (bookMakerMarketHash ? JSON.parse(bookMakerMarketHash) : null) as FancyMarket
    }
    catch (error) {
      this.logger.error(`Get fancy  market from  sb  rest server : ${error.message}`, SbMarketDetailsService.name);
    }
  }


  private async createOrGetMarketType(MARKET_TYPE: string) {
    try {
      const marketType = (await axios.get(`${process.env.API_SERVER_URL}/v1/api/market_type/${MARKET_TYPE}`))?.data;
      if (marketType?.result?.length > 0) return (marketType?.result[0]);
      else {
        const response = (await axios.post(`${process.env.API_SERVER_URL}/v1/api/market_type`, { MARKET_TYPE }))?.data;
        if (response) return await this.createOrGetMarketType(MARKET_TYPE)
      }
    } catch (error) {
      this.logger.error(
        `createOrGetMarketType: ${error}`,
        SbMarketDetailsService.name,
      );
    }
  }


}
