import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import axios from 'axios';
import { LoggerService } from 'src/common';
import { NavgationConfig, NavgationConfigType, NavgationMarketConfig } from 'src/models';
import { MarketBook, MarketBookStatus } from 'src/models/marketBook';



@Injectable()
export class NavigationConfigService implements OnModuleInit {


  constructor(private logger: LoggerService, private configService: ConfigService) {

  }

  async onModuleInit() {
    setTimeout(() => {
      this.checkAndClearClosedNavigationConfig();
    }, 60 * 1000);
  }


  @Cron('0 */3 * * *') // Every 3 hours
  private async checkAndClearClosedNavigationConfig() {
    const navConfigs = await this.getNavgationConfigs();
    if (!navConfigs?.length) return;

    const marketConfigs = navConfigs.filter(nav => nav.TYPE === NavgationConfigType.MARKET);
    const otherConfigs = navConfigs.filter(
      nav => nav.TYPE !== NavgationConfigType.MARKET && nav.TYPE !== NavgationConfigType.EVENT_TYPE
    );

    if (marketConfigs.length) {
      await this.clearClosedNavgationConfigMarket(marketConfigs);
    }
    if (otherConfigs.length) {
      await this.clearClosedNavgationConfigEventGroup(otherConfigs);
    }

    this.logger.info('Cleared closed navigation configs', NavigationConfigService.name);
  }



  async getNavgationConfigs(): Promise<NavgationConfig[]> {
    try {
      const url = `${process.env.API_SERVER_URL}/v1/api/navigation_list`;
      const response = await axios.get(url);

      if (response.data?.result?.length > 0) {
        const navConfigs = response.data.result as NavgationConfig[];

        return navConfigs;
      }
      else return [];

    } catch (err) {
      this.logger.error(`get navgation configs ${err}`, NavigationConfigService.name);
      return [];
    }
  }
  private async clearClosedNavgationConfigMarket(navConfigs: NavgationConfig[]) {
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





 private async clearClosedNavgationConfigEventGroup(navConfigs: NavgationConfig[]): Promise<void> {
    try {
      if (navConfigs.length === 0) return;

      const closedNavIds: string[] = [];

      const navs = navConfigs.filter(nav =>
        nav.TYPE == NavgationConfigType.EVENT ||
        nav.TYPE == NavgationConfigType.RACE ||
        nav.TYPE == NavgationConfigType.GROUP
      );

      for (const nav of navs) {
        const type = nav.TYPE == NavgationConfigType.GROUP ? 'group' : 'event';
        const exists = await this.haveBfNaviagationEntity(type, nav.NAV_ID);
        if (exists === false) {
          closedNavIds.push(nav.NAV_ID);
        }
      }

      if (closedNavIds.length > 0) {
        await this.removeNaviagationConfig(closedNavIds);
      } else {
        this.logger.info(`No closed or missing navigation configs found to remove.`, NavigationConfigService.name);
      }

    } catch (err) {
      this.logger.error(`clearClosedNavgationConfigEventGroup ${err}`, NavigationConfigService.name);
    }
  }



 private async haveBfNaviagationEntity(type: 'group' | 'event', id: string): Promise<boolean | null> {
    try {
      const url = `${process.env.BF_REST_SERVER_URL}/navigation/${type}/${id}`;
      const res = await axios.get(url);
      const data = res?.data?.data;
      if (Array.isArray(data)) {
        return data.length > 0;
      }
      return null;
    } catch (err) {
      this.logger.error(`have Bf Naviagation${type.charAt(0).toUpperCase() + type.slice(1)} ${err}`, NavigationConfigService.name);
      return null;
    }
  }




  private async removeNaviagationConfig(closedMarketids: string[]) {
    try {
      if (closedMarketids.length > 0) {
        const deleteResponse = await axios.post(
          `${process.env.API_SERVER_URL}/v1/api/navigation_list/delete`,
          { NAV_IDS: closedMarketids.join(',') }
        );

        this.logger.info(
          `Removed CLOSED or missing markets from navigation config. ${deleteResponse?.data} Affected market ids: ${closedMarketids.join(', ')}`,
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
