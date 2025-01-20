import axios from 'axios';
import { LoggerService } from 'src/common/logger.service';
import { FancyEventMarket } from 'src/models/fancy';
import { formatString } from 'src/utlities';
import { MarketDetailsDTO } from '../dto/MarketDetails.dto';
import { MarketSelection, SelectionDetails } from 'src/models/selectionDetails';
import { Process, Processor } from '@nestjs/bull';
import { Job } from 'bull';
import { ConfigService } from '@nestjs/config';
import { BookmakerMarket } from 'src/models/bookmaker.market';
import { Placebet } from 'src/models/placebet';
import { RedisMultiService } from 'src/redis/redis.multi.service';
import { CachedKeys } from 'src/utlities/memcachedKeys';
import configuration from 'src/configuration';



@Processor('sb_market_details')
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

  @Process('save_market_details_bookmaker')
  async saveBookMakerMarketDetails(job: Job) {
    try {
      const { MARKET_ID, EVENT_ID, SPORT_ID, SERVICE_ID, PROVIDER_ID } = job.data?.placeBet as Placebet;
      if (!MARKET_ID || !EVENT_ID || !SPORT_ID) {
        console.error("on save save_market_details missed parameter", ' market id: ',
          MARKET_ID, 'event id:', EVENT_ID, 'sport id:', SPORT_ID)
        return
      }
      const marketDetails = await this.getMarketDetails(MARKET_ID, EVENT_ID);
      if (!marketDetails) {
        const bookmakerMarket = await this.getBookMaker(EVENT_ID, SERVICE_ID, PROVIDER_ID);
        if (bookmakerMarket) {
          await this.addBookMakerMarketDetails(bookmakerMarket, SPORT_ID);

        }
        else {
          console.log("Book marker not found", ' market id: ', MARKET_ID, 'event id:', EVENT_ID, 'sport id:', SPORT_ID);
          return;
        }
      }
    } catch (error) {
      console.log(error)
      this.logger.error(
        `create market details : ${error}`,
        SbMarketDetailsService.name,
      );
    }
  }


  private async getBookMaker(eventId, serviceId, providerId) {
    try {
      // const bookMakerEvent = await axios.get(`${this.configService.get('SB_REST_SERVER_URL')}/sb/bm/event-bookmaker/${eventId}/${marketId}`);
      // return ((bookMakerEvent?.data?.message == "Success") ? bookMakerEvent?.data?.data : null) as BookmakerMarket
      const { dragonflyClient, sbHashKey } = configuration
      const field = CachedKeys.getBookMakerHashField(eventId, serviceId, providerId);
      const bookMakerMarketHash = await this.redisMultiService.hGet(dragonflyClient, sbHashKey, field);
      return (bookMakerMarketHash ? JSON.parse(bookMakerMarketHash) : null) as BookmakerMarket
    }
    catch (error) {
      this.logger.error(`Get book maker from sb rest server : ${error.message}`, SbMarketDetailsService.name);
    }
  }




  private async addBookMakerMarketDetails(bookMakerMarket: BookmakerMarket, eventTypeId): Promise<MarketDetailsDTO> {
    try {
      const externalMarketId = `${bookMakerMarket.marketId}`;
      const eventId = bookMakerMarket.eventId;
      const marketStartTime = new Date()
      const marketTypeName = "bookmaker"
      if (!marketTypeName) return null
      const marketType = await this.createOrGetMarketType(marketTypeName);
      if (!marketType) return null
      const market_type_id = marketType?.ID;
      let marketDetails = new MarketDetailsDTO();
      marketDetails.SPORT_ID = Number(eventTypeId);
      marketDetails.EVENT_ID = eventId;
      let eventIds = null;
      let parentEventName = ''
      const marketName = formatString(bookMakerMarket.name);
      marketDetails.PARENT_EVENTS_IDS = eventIds
      marketDetails.COMPETITION_NAME
      marketDetails.EXTERNAL_MARKET_ID = externalMarketId;
      marketDetails.MARKET_NAME = marketName;
      marketDetails.MARKET_START_TIME = new Date(marketStartTime);
      marketDetails.EVENT_NAME = marketName
      marketDetails.PARENT_EVENT_NAME = formatString(parentEventName);
      marketDetails.COMPETITION_NAME = bookMakerMarket.competition?.name;
      marketDetails.RACE_NAME = '';
      marketDetails.VENUE = '';
      marketDetails.MARKET_BETTING_TYPE = 0;
      marketDetails.MARKET_TYPE_ID = market_type_id;
      marketDetails.MARKET_STATUS = 0;
      const saveMaketDetsils = await axios.post(`${process.env.API_SERVER_URL}/v1/api/market_details`, marketDetails)
      const marketId = saveMaketDetsils?.data?.result[0]?.INSERT_MARKET_DETAILS;
      if (saveMaketDetsils?.data?.status != 'error')
        console.log('Book Maker Market Deatils saved to DB', externalMarketId, eventId);
      else {
        console.error(saveMaketDetsils?.data?.result)
      }
      if (marketId) {
        marketDetails.ID = Number(marketId)
        const marketCatalogueRunners = Object.values(bookMakerMarket.runners)
        await Promise.all(marketCatalogueRunners?.map(async (runner) => {
          let selectionDetails: SelectionDetails = new SelectionDetails();
          selectionDetails.EXTERNAL_SELECTION_ID = runner?.selectionId;
          selectionDetails.SELECTION_NAME = runner?.runnerName;
          const saveSelection = await axios.post(`${process.env.API_SERVER_URL}/v1/api/selection_details`, selectionDetails);
          console.log('on save selection ', externalMarketId, runner?.selectionId, saveSelection?.data)
          const selectionId = saveSelection?.data?.result[0]?.INSERT_SELECTION_DETAILS;
          if (selectionId) {
            let marketSelection: MarketSelection = new MarketSelection()
            marketSelection.SELECTION_DETAILS_ID = selectionId
            marketSelection.HANDICAP = 0;
            marketSelection.MARKET_DETAILS_ID = marketId
            const market_selection = await axios.post(`${process.env.API_SERVER_URL}/v1/api/market_selection`, marketSelection);
            console.log('on save market_selection', externalMarketId, market_selection?.data)
          } else {
            console.error('Error in creating selection. ', externalMarketId, saveSelection?.data)
          }
        }))
        return marketDetails
      }
    }
    catch (error) {
      this.logger.error(
        `add Market Details : ${error}`,
        SbMarketDetailsService.name,
      );

    }

  }




  @Process('save_market_details_fancy')
  async saveFancyMarketDetails(job: Job) {
    try {
      const { market_id, event_id, sport_id } = job.data;
      if (!market_id || !event_id || !sport_id) {
        console.error("on save save_market_details missed parameter", ' market id: ',
          market_id, 'event id:', event_id, 'sport id:', sport_id)
        return
      }
      const marketDetails = await this.getMarketDetails(market_id, event_id);
      if (!marketDetails) {
        const FancyMarket = await this.getFancyMarket(event_id, market_id);
        if (FancyMarket) {
          await this.addFancyMarketDetails(FancyMarket, event_id, sport_id);
        }
        else {
          console.error("Fancy not found", ' market id: ', market_id, 'event id', event_id, 'sport id', sport_id);
          return;
        }
      }
    } catch (error) {
      console.log(error)
      this.logger.error(
        `create market details : ${error}`,
        SbMarketDetailsService.name,
      );
    }
  }



  private async getFancyMarket(eventId: string, marketId: string) {
    try {
      const bookMakerEvent = await axios.get(`${this.configService.get('SB_REST_SERVER_URL')}/sb/fancy/event-market/${eventId}/${marketId}`);
      return ((bookMakerEvent?.data?.message == "Success") ? bookMakerEvent?.data?.data : null) as FancyEventMarket
    }
    catch (error) {
      this.logger.error(`Get fancy  market from  sb  rest server : ${error.message}`, SbMarketDetailsService.name);
    }
  }



  private async addFancyMarketDetails(fancyMarket: FancyEventMarket, eventId: string, sport_id): Promise<MarketDetailsDTO> {
    try {
      const externalMarketId = `${fancyMarket?.id}`;
      const marketStartTime = fancyMarket?.auto_suspend_time ?? new Date();
      const marketTypeName = "Fancy"
      if (!marketTypeName) return null
      const marketType = await this.createOrGetMarketType(marketTypeName);
      if (!marketType) return null
      const market_type_id = marketType?.ID;
      let marketDetails = new MarketDetailsDTO();
      marketDetails.SPORT_ID = Number(sport_id);
      marketDetails.EVENT_ID = eventId;
      let eventIds = null;
      let parentEventName = ''
      const marketName = formatString(fancyMarket?.name);
      marketDetails.PARENT_EVENTS_IDS = eventIds
      marketDetails.EXTERNAL_MARKET_ID = externalMarketId;
      marketDetails.MARKET_NAME = marketName;
      marketDetails.MARKET_START_TIME = new Date(marketStartTime);
      marketDetails.EVENT_NAME = marketName
      marketDetails.PARENT_EVENT_NAME = formatString(parentEventName);
      marketDetails.COMPETITION_NAME = '';
      marketDetails.RACE_NAME = '';
      marketDetails.VENUE = '';
      marketDetails.MARKET_BETTING_TYPE = 7;
      marketDetails.MARKET_TYPE_ID = market_type_id;
      marketDetails.MARKET_STATUS = 0;
      const saveMaketDetsils = await axios.post(`${process.env.API_SERVER_URL}/v1/api/market_details`, marketDetails)
      // const marketId = saveMaketDetsils?.data?.result[0]?.INSERT_MARKET_DETAILS;
      if (saveMaketDetsils?.data?.status != 'error')
        console.log(' Fancy Market Deatils saved to DB', externalMarketId, eventId);
      else {
        console.error(saveMaketDetsils?.data?.result)
        this.logger.error(
          `Error unable to create  MarketDetails : `,
          SbMarketDetailsService.name,
        );
        return;
      }
      return marketDetails
    }

    catch (error) {
      this.logger.error(
        `add Market Details : ${error}`,
        SbMarketDetailsService.name,
      );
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
