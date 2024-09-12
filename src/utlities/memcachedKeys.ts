

const ACTIVE_SPORT_IDS_WL = "active_sport_wl";
const SPORT_CHANGE = "db:change:wl_supported_sports"

export class CachedKeys {

  static getSportIdsCacheWLKey(domain_name) {
    return ACTIVE_SPORT_IDS_WL+"_"+domain_name;
  }

  static getSportDBChangeCacheKey(){
   return SPORT_CHANGE;
  }

}
