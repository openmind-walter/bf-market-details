export * from './bfApiTypes';


export enum SBType {
    BOOKMAKER = "ODDS",
    FANCY = "LINE"
}

export class ActiveBookmakerWL {
    DOMAIN_NAME: string;
    BOOKMAKER_IDS: string
}


export class BookmakerWLChange {
    domain_name: string;
    bookmaker_id: string;
    is_active: Boolean;
}





