

const ACTIVE_SPORT_IDS_WL = "active_sport_wl";
const ACTIVE_BOOKMAKER__WL = " ACTIVE_bookmaker_wl"
const SPORT_CHANGE = "db:changes:sport"

export class CachedKeys {

  static getSportIdsCacheWLKey(domain_name) {
    return ACTIVE_SPORT_IDS_WL + "_" + domain_name;
  }

  static getBMCachedWLKey(domain_name) {
    return ACTIVE_BOOKMAKER__WL + '_' + domain_name
  }

  static getSportQuoteChangeCacheKey() {
    return SPORT_CHANGE;
  }



    static getBookMakerHashField(eventId, serviceId, providerId, MARKET_ID) {
    if (providerId == '4')
      return `manual_market_${eventId}_${serviceId}_${MARKET_ID}`;

    return `sb_BM_${eventId}_${serviceId}_${providerId}`;
  }


  static getFancyStoreHashField(eventId, serviceId, providerId) {
    return `sb_fancy_store_${eventId}_${serviceId}_${providerId}`;
  }
}
