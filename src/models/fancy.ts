export class FancyEventMarket {

    createdDate: string;
    marketId: string;
    ninewMarketId: number;
    eventId: string;
    operatorId?: number;
    marketOddsId?: string;
    marketName: string;
    eventName: string;
    competitionName: string;
    category: string;
    externalCategory: string;
    priority: number;
    active: boolean;
    minBetSize: number;
    maxBetSize: number;
    maxMarketVolume: number;
    priceYes: number;
    priceNo: number;
    spreadYes: number;
    spreadNo: number;
    ballRunning: boolean;
    suspended: boolean;
    closed: boolean;
    priceResult?: number;
    autoUpdate: boolean;
    settlementDate: number;
    voidMarket: boolean;
}

