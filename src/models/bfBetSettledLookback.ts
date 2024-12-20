import { BFBetResult } from ".";


export interface BFBetSettledLookback {
    ID: number;
    BF_BET_ID: string;
    BF_ACCOUNT: string
    RESULT: BFBetResult,
    MARKET_ID: string;
    SELECTION_ID: string
}


export class Resettlements {
    MARKET_ID: string;
    SELECTION_ID: number;
    RESULT: BFBetResult;
    NEW_RESULT: BFBetResult;
    PROVIDER: string;
}


export type BFBetGroupedByAccount = {
    [bf_username: string]: BFBetSettledLookback[];
};

