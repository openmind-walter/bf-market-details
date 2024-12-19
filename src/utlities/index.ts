
import { parseISO, isBefore, isEqual, addDays, format } from 'date-fns';
import { fromZonedTime } from 'date-fns-tz'
import { BFBetGroupedByAccount, BFBetSettledLookback } from 'src/models/bfBetSettledLookback';




export function getIndex(enumType: any, value: any): number {
  const index = Object.values(enumType).indexOf(value);
  return index !== -1 ? index : -1; // Return -1 if not found
}

export function getValueFromIndex(enumType: any, index: number): any {
  const keys = Object.keys(enumType).filter(k => isNaN(Number(k))); // Filter out numeric keys
  return enumType[keys[index]];
}



export function arrayToObjectString(arr: number[]): string {
  const obj = arr.reduce((acc, value, index) => {
    if (index === 0) {
      return `{${value}`;
    } else {
      return `${acc},${value}`;
    }
  }, '');

  return `${obj}}`;
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}


export function getUkDate(date: Date) {

  return fromZonedTime(date, 'Europe/London');

}




export function formatToCustomDateString(date: Date): string {
  return format(date, 'MM/dd/yyyy, hh:mm:ss a');
}

export function formatString(input: string): string {
  if (!input) return input
  const trimmedString = input.trim();
  const escapedString = trimmedString.replace(/'/g, "''");
  const formattedString = '' + `${escapedString}`;
  return formattedString;
}

export function getSanitizedRedisUrl(redisUrl: string): string {
  return redisUrl && redisUrl.endsWith('/') ? redisUrl.slice(0, -1) : redisUrl;
}


export function makeUniqueItems(input: string): string {
  const uniqueItems = [...new Set(input.split(','))]?.map(bmId => bmId?.trim());
  return uniqueItems.join(',');
}

export function groupByBFAccount(bets: BFBetSettledLookback[]): BFBetGroupedByAccount {
  return bets.reduce((grouped, bet) => {
    const bf_username = bet.BF_ACCOUNT;
    if (!grouped[bf_username]) {
      grouped[bf_username] = [];
    }
    grouped[bf_username].push(bet);
    return grouped;
  }, {} as BFBetGroupedByAccount);
}
