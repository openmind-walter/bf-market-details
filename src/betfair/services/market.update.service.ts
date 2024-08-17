import { Injectable } from '@nestjs/common';
import { LoggerService } from 'src/common/logger.service';
import { Client } from 'pg';
import { Placebet } from 'src/models/placebet';
import { MarketDetailsService } from './market.details.service';



@Injectable()
export class MarketUpdateService {

  private client: Client;
  constructor(

    private logger: LoggerService,

    private marketDetailsService: MarketDetailsService,
  ) {

    this.updateMarketDetails();
  }



  async updateMarketDetails()
  {
      try {
        await await  this.marketDetailsService.checkUpdateFromPlaceBet()
          this.client = new Client({
              connectionString: process.env.POSTGRES_URL
          });
          await this.client.connect();
          this.client.on('notification', async (msg) => {  
              const placebet = JSON.parse(msg?.payload) as Placebet;
              console.log('DB place bet notification ', placebet)
            if( placebet)
            await  this.marketDetailsService.getCheckMarketDetilsUpdate(placebet.MARKET_ID)      
          });
          await this.client.query('LISTEN placebet');

      } catch (err) {
          this.logger.error(` subscribe placebet databse notification : can't connect  to database`, MarketUpdateService.name);
      }

  }

}
