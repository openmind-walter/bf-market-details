import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { LoggerService } from 'src/common';
import { NavgationMarketConfig } from 'src/models';
import { MarketBook, MarketBookStatus } from 'src/models/marketBook';



@Injectable()
export class NavigationConfigService implements OnModuleInit {


  constructor(private logger: LoggerService, private configService: ConfigService) {

  }

  async onModuleInit() {
    setInterval(() => {
      this.checkAndClearClosedNavigationMarketConfig();
    }, 60 * 1000);
  }


  private async checkAndClearClosedNavigationMarketConfig() {
    const marketConfigs = await this.getNavgationMarketConfigs();
    if (!marketConfigs?.length) return;
    if (marketConfigs.length) {
      await this.clearClosedNavgationConfigMarket(marketConfigs);
    }
    this.logger.info('Cleared closed navigation configs', NavigationConfigService.name);
  }



  async getNavgationMarketConfigs(): Promise<NavgationMarketConfig[]> {
    try {
      const url = `${process.env.API_SERVER_URL}/v1/api/navigation_list/market`;
      const response = await axios.get(url);

      if (response.data?.result?.length > 0) {
        const navConfigs = response.data.result as NavgationMarketConfig[];

        return navConfigs;
      }
      else return [];
    } catch (err) {
      this.logger.error(`get navgation configs ${err}`, NavigationConfigService.name);
      return [];
    }
  }
  private async clearClosedNavgationConfigMarket(navConfigs: NavgationMarketConfig[]) {
    try {
      // const url = `${process.env.API_SERVER_URL}/v1/api/navigation_list/market`;
      if (navConfigs?.length == 0) return;
      const chunkSize = 10;
      const closedMarketids: string[] = [];
      for (let i = 0; i < navConfigs.length; i += chunkSize) {
        const chunk = navConfigs.slice(i, i + chunkSize);
        const marketIds = chunk.map(item => item.NAV_ID);
        const marketIdString = marketIds.join(',');

        const marketBookUrl = `${process.env.BF_REST_SERVER_URL}/bf/list-market-book?marketIds=${marketIdString}&bestPricesDepth=1`;

        let marketBookResponse: MarketBook[] = [];

        try {
          const res = await axios.get(marketBookUrl);
          marketBookResponse = res?.data?.data || [];
        } catch (err) {
          this.logger.error(`Failed to fetch market books for IDs: ${marketIdString} for  clearClosedNavgationConfigMarket`, NavigationConfigService.name);
          continue; // Skip this chunk if it fails
        }

        const marketMap = new Map<string, MarketBook>();
        marketBookResponse.forEach(book => marketMap.set(book.marketId, book));

        for (const nav of chunk) {
          const market = marketMap.get(nav.NAV_ID);
          if (market?.status == MarketBookStatus.CLOSED) {
            closedMarketids.push(nav.NAV_ID);
          }
        }

        this.logger.info(`Checked NAV_IDs: ${marketIdString}`, NavigationConfigService.name);
      }

      await this.removeNaviagationConfig(closedMarketids);

    } catch (error) {
      this.logger.error(`clearClosedNavgationConfigMarket failed: ${error}`, NavigationConfigService.name);
    }
  }



  private async removeNaviagationConfig(closedMarketids: string[]) {
    try {
      if (closedMarketids.length > 0) {
        await axios.post(
          `${process.env.API_SERVER_URL}/v1/api/navigation_list/delete`,
          { NAV_IDS: closedMarketids.join(',') }
        );

        this.logger.info(
          `Removed CLOSED or missing markets from navigation config.  Affected market ids: ${closedMarketids.join(', ')}`,
          NavigationConfigService.name
        );
      } else {
        this.logger.info(`No closed/missing markets found for  clear Closed navgation config market`, NavigationConfigService.name);
      }
    } catch (err) {
      this.logger.error(` removeNaviagationConfig ${err}`, NavigationConfigService.name);
      return null;
    }
  }

}
