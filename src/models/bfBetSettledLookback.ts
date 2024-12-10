import { BFBetResult } from ".";


export interface BFBetSettledLookback {
    ID: number;
    BF_BET_ID: string;
    BF_ACCOUNT: string
    RESULT: BFBetResult | any
}


export class Resettlements {
    BF_PLACEBET_ID: number;
    RESULT: BFBetResult;
    NEW_RESULT: BFBetResult
    PROVIDER: string
}


export type BFBetGroupedByAccount = {
    [bf_username: string]: BFBetSettledLookback[];
};

