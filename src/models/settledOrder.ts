import { BetStatus, BFBetResult, Side } from 'src/models';



export class SettledOrder {
  betIds: string;
  customerOrderRefs: string;
  bf_username: string;
  betStatus: BetStatus = BetStatus.SETTLED;
}


export interface GetSettledOrder {
  eventTypeId: string;
  eventId: string;
  marketId: string;
  selectionId: number;
  handicap: number;
  betId: string;
  placedDate: string;
  persistenceType: "LAPSE" | "PERSIST";
  orderType: "LIMIT"
  side: Side;
  betOutcome: BFBetResult
  priceRequested: number;
  settledDate: string;
  lastMatchedDate: string;
  betCount: number;
  priceMatched: number;
  priceReduced: boolean;
  sizeSettled: number;
  profit: number;
  customerOrderRef: string;
}


