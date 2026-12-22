import { type Ledger, type Tx, isCredit, sum, MOVE_RE, PAYPAY_IN } from './ledger';

/* 一次性花销:记账时勾了「一次性」,或备注里写了搬家 / 初期费用 / 订金等(明确取消勾选 once=false 则不算)。月度预算不算它 */
export const isOneOff = (x: { once?: unknown; note?: unknown }): boolean => (x.once === false ? false : !!x.once || MOVE_RE.test(String(x.note ?? '')));

export interface Recon {
  kind: 'pp' | 'bank';
  from: string; // 上次截图日
  to: string; // 这次截图日
  oldVal: number;
  newVal: number;
  actual: number; // 余额实际变化
  expected: number; // 按记账推算的变化
  diff: number; // actual − expected;负数 = 余额比记账推算的少
  suspects: (string | number)[]; // 可能记错支付方式的信用卡那几笔 id
}

/* PayPay 残高:两次截图之间,余额的实际变化 和 记账推算的变化(收到的钱 − 用残高付的款)对不对得上 */
export function reconPayPay({ D, A }: Ledger, old: { val: number; upd: string }, neu: { val: number; upd: string }): Recon | null {
  if (!old || !neu || neu.upd <= old.upd) return null;
  const inWin = (d: string) => d > old.upd && d <= neu.upd;
  const inc = sum(A.inc.filter((x: Tx) => inWin(x.date) && PAYPAY_IN.test(String(x.ref ?? '')) && x.dst !== 'cash'));
  const out = sum(D.filter((x) => inWin(x.date) && x.method === 'paypay'));
  const topup = sum((A.xf || []).filter((x: Tx) => inWin(x.date)));
  const actual = neu.val - old.val;
  const expected = inc - out + topup;
  const diff = actual - expected;
  const suspects = diff < 0 ? D.filter((x) => inWin(x.date) && isCredit(x.method) && x.amt === -diff).map((x) => x.id) : [];
  return { kind: 'pp', from: old.upd, to: neu.upd, oldVal: old.val, newVal: neu.val, actual, expected, diff, suspects };
}

const crosses27 = (a: string, b: string): boolean => {
  for (let d = a; d < b; ) {
    const t = new Date(`${d}T00:00:00Z`);
    t.setUTCDate(t.getUTCDate() + 1);
    d = t.toISOString().slice(0, 10);
    if (d > b) break;
    if (d.slice(8) === '27') return true;
  }
  return false;
};

/* ゆうちょ:同理。信用卡每月 27 日扣款,中间跨过 27 日就不检查(账单扣款额不在这里推算) */
export function reconBank({ D, A }: Ledger, old: { val: number; upd: string }, neu: { val: number; upd: string }, cashWallet: boolean): Recon | null {
  if (!old || !neu || neu.upd <= old.upd || crosses27(old.upd, neu.upd)) return null;
  const inWin = (d: string) => d > old.upd && d <= neu.upd;
  const ms = cashWallet ? ['bank'] : ['bank', 'cash'];
  const inc = sum(A.inc.filter((x: Tx) => inWin(x.date) && !PAYPAY_IN.test(String(x.ref ?? '')) && x.dst !== 'cash'));
  const out = sum(D.filter((x) => inWin(x.date) && ms.includes(x.method))) + sum((A.xf || []).filter((x: Tx) => inWin(x.date)));
  const actual = neu.val - old.val;
  const expected = inc - out;
  return { kind: 'bank', from: old.upd, to: neu.upd, oldVal: old.val, newVal: neu.val, actual, expected, diff: actual - expected, suspects: [] };
}

/* 投资截图读错:突然变成 0,或一天内变化超过 20% */
export function reconAsset(oldVal: number, newVal: number): 'zero' | 'jump' | null {
  if (!(oldVal > 0)) return null;
  if (newVal <= 0) return 'zero';
  return Math.abs(newVal - oldVal) / oldVal >= 0.2 ? 'jump' : null;
}

/* 信用卡账单还没更新的提醒:每月 20 日起、扣款日(27 日)之前,这张卡本月的账单还没截图 */
export interface BillInfo { val: number; pay?: string; upd?: string }
export function billsDue(today: string, bills: Record<string, BillInfo> | undefined, keys: [string, string][]): { key: string; name: string; last: string }[] {
  const day = +today.slice(8);
  if (day < 20 || day >= 27) return [];
  const ym = today.slice(0, 7);
  return keys
    .filter(([k]) => !((bills || {})[k] && String((bills || {})[k].pay || '').slice(0, 7) === ym))
    .map(([k, name]) => ({ key: k, name, last: (bills || {})[k]?.upd || '' }));
}
