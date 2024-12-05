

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

}
