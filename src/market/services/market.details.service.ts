import axios, { AxiosInstance } from 'axios';
import { LoggerService } from 'src/common';
import { MarketBettingType, MarketCatalogue, MarketStatus, } from 'src/models';
import { MarketSelection, SelectionDetails } from 'src/models/selectionDetails';
import { arrayToObjectString, formatString, getIndex } from 'src/utlities';
import { MarketDetailGet, MarketDetails } from '../../models/marketDetails';
import { SportType } from '../../models/sportType';
import { MarketDetailsDTO } from '../dto/MarketDetails.dto';
import { Inject, Injectable } from '@nestjs/common';



@Injectable()
export class MarketDetailsService {
  constructor(
    @Inject('AXIOS_POOL_INSTANCE') private readonly axios: AxiosInstance,
    private logger: LoggerService
  ) {
  }
  /**
   * Creates market details for a given market catalogue.
   * @param marketCatalogue The market catalogue for which to create market details.
   * @returns A promise that resolves to the created market details.
   * @throws {InternalServerErrorException} If an error occurs while creating the market details.
   */
  async createMarketDetails(marketCatalogue: MarketCatalogue, selection_id) {
    try {
      if (!marketCatalogue) return
      const marketDetails = (await axios.get(`${process.env.API_SERVER_URL}/v1/api/market_details/byEvent/${marketCatalogue?.event?.id?.toString()}/${marketCatalogue.marketId}`))?.data?.result;
      const marketDeatailsData = (marketDetails?.length ? marketDetails : []) as MarketDetailGet[]
      const marketDeatail = marketDeatailsData.find(m => m.EVENT_ID == marketCatalogue.event.id && m.EXTERNAL_MARKET_ID == marketCatalogue.marketId);
      // if (marketDetails) return await this.getWithDirtyCheckingInspection(marketCatalogue, marketDetails)
      if (marketDeatail) return;
      return await this.addMarketDetails(marketCatalogue)
    }
    catch (error) {
      this.logger.error(
        `create market details : ${error}`,
        MarketDetailsService.name,
      );

    }

  }


  async getCheckMarketDetilsUpdate(data: { market_id, selection_id }) {
    try {
      const { market_id, selection_id } = data;
      const market = await this.getMarkets([market_id]);
      if (market) { return await this.createMarketDetails(market, selection_id); }
      else {
        console.error(`Market Catalogue not found for id: ${market_id}`);
        return
      }
    } catch (err) {
      this.logger.error(
        `get check market detils update: ${err}`,
        MarketDetailsService.name,
      );
    }
  }


  /**
   * Adds market details for a given market catalogue.
   *
   * @param marketCatalogue - The market catalogue containing the details of the market.
   * @returns A promise that resolves to the saved market details.
   * @throws {InternalServerErrorException} If an error occurs while adding the market details.
   */
  private async addMarketDetails(marketCatalogue: MarketCatalogue): Promise<MarketDetailsDTO> {
    try {
      let marketDeatailId = null;
      const externalMarketId = marketCatalogue.marketId;
      const eventTypeId = marketCatalogue.eventType.id;
      const marketStartTime = marketCatalogue.marketStartTime;
      const isRacingSport = SportType.RACING_SPORTS.has(Number(eventTypeId));
      let raceName: string | null = null;
      if (isRacingSport)
        raceName = marketCatalogue.marketName;
      const marketTypeName = marketCatalogue?.description?.marketType;
      if (!marketTypeName) return null
      const marketType = await this.createOrGetMarketType(marketTypeName);
      if (!marketType) return null
      const market_type_id = marketType?.ID;
      let marketDetails = new MarketDetailsDTO();
      marketDetails.SPORT_ID = Number(eventTypeId);
      marketDetails.EVENT_ID = marketCatalogue?.event?.id || ''; //to review
      let events = await this.getEventMarkets(externalMarketId)
      let eventIds = null;
      let parentEventName = ''
      if (events?.length) {
        eventIds = arrayToObjectString(events?.map(e => e?.id))
        parentEventName = events[events.length - 1]?.name
      }
      const marketName = formatString(marketCatalogue.marketName);
      marketDetails.PARENT_EVENTS_IDS = eventIds
      marketDetails.EXTERNAL_MARKET_ID = externalMarketId;
      marketDetails.MARKET_NAME = marketName;
      marketDetails.MARKET_START_TIME = new Date(marketStartTime);
      marketDetails.EVENT_NAME = formatString(marketCatalogue?.event?.name) || '';
      marketDetails.PARENT_EVENT_NAME = formatString(parentEventName);
      marketDetails.COMPETITION_NAME = formatString(marketCatalogue?.competition?.name) || '';
      marketDetails.RACE_NAME = formatString(raceName) || '';
      marketDetails.VENUE = formatString(marketCatalogue?.event?.venue) || '';
      marketDetails.MARKET_BETTING_TYPE = getIndex(MarketBettingType, marketCatalogue.description.bettingType) ?? 0;
      marketDetails.MARKET_TYPE_ID = market_type_id;
      marketDetails.MARKET_STATUS = MarketStatus.OPEN
      const saveMaketDetsils = await axios.post(`${process.env.API_SERVER_URL}/v1/api/market_details`, marketDetails)
      // console.log('on save market deatils  ', externalMarketId, marketCatalogue?.event?.id, marketCatalogue.marketId, saveMaketDetsils?.data)
      if (saveMaketDetsils?.data?.result?.length > 0) {
        marketDeatailId = saveMaketDetsils.data.result[0]?.INSERT_MARKET_DETAILS;
      }
      if (!marketDeatailId) {
        console.error("Error unable to create  market details", saveMaketDetsils?.data)
        this.logger.error(
          `Error unable to create BF  MarketDetails `,
          MarketDetailsService.name,
        );
        return null;
      }


      if (marketDeatailId) {

        if (marketCatalogue?.runners?.length == 0) return;
        const runnerIds = marketCatalogue?.runners.map(runner => runner.selectionId).join(',');
        const selections = await this.getSelectionDetails(runnerIds);
        for (let i = 0; i < marketCatalogue?.runners?.length; i++) {
          const runner = marketCatalogue?.runners[i]
          if (runner) {
            let selectionId = null;
            const isSelectionExists = (marketCatalogue?.description.bettingType == MarketBettingType.ASIAN_HANDICAP_SINGLE_LINE ||
              marketCatalogue?.description.bettingType == MarketBettingType.ASIAN_HANDICAP_DOUBLE_LINE
            ) ? false : selections.find(selection => selection?.EXTERNAL_SELECTION_ID == runner?.selectionId)
            if (!isSelectionExists) {
              let selectionDetails: SelectionDetails = new SelectionDetails();
              selectionDetails.EXTERNAL_SELECTION_ID = runner?.selectionId;
              selectionDetails.SELECTION_NAME = runner?.runnerName;
              
              const saveSelection = await axios.post(`${process.env.API_SERVER_URL}/v1/api/selection_details`, selectionDetails);
              // console.log('on save selection ', marketDeatailId, marketCatalogue.marketId, runner?.selectionId, saveSelection?.data)
              selectionId = saveSelection?.data?.result[0]?.INSERT_SELECTION_DETAILS;
              if (!selectionId)
                console.error('Error in creating selection. ', marketCatalogue.marketId, saveSelection?.data)
            }
            else
              selectionId = isSelectionExists?.ID;

            if (selectionId) {
              let marketSelection: MarketSelection = new MarketSelection()
              marketSelection.SELECTION_DETAILS_ID = selectionId
              marketSelection.HANDICAP = runner?.handicap ?? 0;
              marketSelection.MARKET_DETAILS_ID = marketDeatailId;
              marketSelection.SORT_PRIORITY= runner?.sortPriority ?? 0;
              await axios.post(`${process.env.API_SERVER_URL}/v1/api/market_selection`, marketSelection);
            }
            else
              console.error(`on save market selection BF market , selection id  not found `)
          }
          else
            console.error(`on save selection BF market , selection  not found form marketCatloge`)
        }
      }
    }
    catch (error) {
      this.logger.error(
        `add Market Details : ${error}`,
        MarketDetailsService.name,
      );

    }

  }

  /**
   * Updates the market details with the provided marketCatalogue.
   * @param marketDetails - The current market details.
   * @param marketCatalogue - The market catalogue containing the updated details.
   * @returns The updated market details.
   * @throws InternalServerErrorException if there is an error while updating the market details.
   */
  private async updateMarketDetails(marketDetails, marketCatalogue: MarketCatalogue) {
    const staleMarketDetails = { ...marketDetails, marketStartTime: marketCatalogue.marketStartTime }
    try {
      return (await axios.post(`${process.env.API_SERVER_URL}/v1/api/market_details/${marketDetails.marketId}`,
        staleMarketDetails
      ))?.data;
    } catch (error) {
      this.logger.error(
        `update Market Details: ${error}`,
        MarketDetailsService.name,
      );
    }
  }


  /**
   * Checks if the market is dirty by comparing the market start time in the `marketDetails`
   * object with the market start time in the `marketCatalogue` object. If the market is dirty,
   * it updates the `marketDetails` object and returns it. Otherwise, it returns the `marketDetails`
   * object as is.
   *
   * @param marketCatalogue - The market catalogue object.
   * @param marketDetails - The market details object.
   * @returns The updated `marketDetails` object if the market is dirty, otherwise the original `marketDetails` object.
   */
  private async getWithDirtyCheckingInspection(marketCatalogue: MarketCatalogue, marketDetails: MarketDetails) {
    const isMarketDirty = new Date(
      marketDetails.market_start_time)?.getTime()
      != new Date(marketCatalogue.marketStartTime)?.getTime();
    if (true) {
      return await this.updateMarketDetails(marketDetails, marketCatalogue);
    }
    return marketDetails;
  }


  /**
   * Creates or gets a market type based on the provided market type name.
   * @param marketTypeName - The name of the market type.
   * @returns A promise that resolves to the MarketType object.
   */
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
        MarketDetailsService.name,
      );
    }
  }





  private async getSelectionDetails(SELECTION_IDS) {
    try {
      return (await axios.post(`${process.env.API_SERVER_URL}/v1/api/selection_details/bySelections`, { SELECTION_IDS }))?.data?.result as { ID, SELECTION_NAME, EXTERNAL_SELECTION_ID }[];
    }
    catch (error) {
      this.logger.error(
        `get  market Selection details ${SELECTION_IDS} : ${error}`,
        MarketDetailsService.name,
      );
    }
  }





  private async getEventMarkets(id, local = 'en') {
    try {
      const params = local ? { local } : {};
      const baseUrl = process.env.BF_REST_SERVER_URL;
      const url = `${baseUrl}/navigation/market-event/${id}`;
      const response = await axios.get(url, { params });
      return response?.data?.data
    } catch (error) {
      this.logger.error(`Get Event Markets: ${error}`, MarketDetails.name);
      return null;
    }
  }




  private async getMarkets(marketIds: string[], local?) {
    try {
      const url = `${process.env.BF_REST_SERVER_URL}/bf/market_status`
      const params = { ids: marketIds.join(','), local };
      const response = await this.axios.get(url, { params });
      return (response?.data?.data && response?.data?.data?.length != 0) ? response.data?.data : null;
    } catch (error) {
      this.logger.error(`Get  Markets : ${error}`, MarketDetails.name);
    }
  }

}
