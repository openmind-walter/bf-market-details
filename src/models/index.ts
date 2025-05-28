export * from './bfApiTypes';


export enum SBType {
    BOOKMAKER = "ODDS",
    FANCY = "LINE"
}

export class BookmakerWL {
    DOMAIN_NAME: string;
    ACTIVE_BOOKMAKERS: string;
    INACTIVE_BOOKMAKERS: string
}

export class BookmakerWLDto {
    domain_name: string;
    active_bookmakers: string[];
    inactive_bookmakers: string[];
}

export class BookmakerWLChange {
    domain_name: string;
    bookmaker_id: string;
    is_active: Boolean;
}



export enum Side {
    LAY = "LAY",
    BACK = "BACK"
}


export enum BFBetResult {
    LOST = 'LOST',
    WON = 'WON',
    null = null,
    VOID = 'VOID'
}


export interface NavgationMarketConfig {
    ID: number,
    NAV_ID: string
}


export interface NavgationConfig {
    NAV_ID: string, TYPE: string
}


export enum NavgationConfigType {
    MARKET = "MARKET",
    GROUP = "GROUP",
    RACE = "RACE",
    EVENT = "EVENT",
    EVENT_TYPE = "EVENT_TYPE"
}


