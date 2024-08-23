export class Balance {
    availableToBetBalance: number;
    exposure: number;
    retainedCommission: number;
    exposureLimit: number;
    discountRate: number;
    pointsBalance: number;
    wallet: string;
  }
  
  export class BetfairAccountData {
    bf_username: string;
    type: string;
    balance: Balance;
  }
  

  