export class PriceSize {
    price: number;
    size: number;
}



export enum MarketBookStatus {
    INACTIVE = 'INACTIVE',
    OPEN = 'OPEN',
    SUSPENDED = 'SUSPENDED',
    CLOSED = 'CLOSED'
}

export enum RunnerStatus {
    ACTIVE = 'ACTIVE',
    WINNER = 'WINNER',
    LOSER = 'LOSER',
    REMOVED_VACANT = 'REMOVED_VACANT',
    REMOVED = 'REMOVED',
    HIDDEN = 'HIDDEN'
}



export class MarketbookRunner {
    selectionId: number;
    handicap: number;
    status: RunnerStatus;
    totalMatched: number;
    ex: {
        availableToBack: PriceSize[];
        availableToLay: PriceSize[];
        tradedVolume: PriceSize[];
    }
}

export class MarketBook {
    marketId: string;
    isMarketDataDelayed: boolean;
    status: MarketBookStatus;
    betDelay: number;
    bspReconciled: boolean;
    complete: boolean;
    inplay: boolean;
    numberOfWinners: number;
    numberOfRunners: number;
    numberOfActiveRunners: number;
    totalMatched: number;
    totalAvailable: number;
    crossMatching: boolean;
    runnersVoidable: boolean;
    version: number;
    runners: MarketbookRunner[];

}





