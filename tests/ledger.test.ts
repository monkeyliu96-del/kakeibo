import { describe, it, expect } from 'vitest';
import {
  prevM, isCredit, bmOf, flowOf, stockOf, walletNowOf, newCardSinceOf, savedSinceOf, MOVE_RE, unpaidCardOf, cashNowOf, totalOf,
  type Tx, type Assets, type Ledger,
} from '../src/core/ledger';

const yen = (n: number) => '¥' + n;
let seq = 0;
const tx = (amt: number, method: string, date: string, extra: Partial<Tx> = {}): Tx => ({ id: ++seq, amt, method, date, ...extra });
const assets = (o: Partial<Assets> = {}): Assets => ({ cash: 0, start: '2026-11-01', inc: [], assets: [], ...o });
const led = (D: Tx[], A: Assets): Ledger => ({ D, A });

describe('日期和分类的小工具', () => {
  it('prevM 能跨年', () => {
    expect(prevM('2026-01')).toBe('2025-12');
    expect(prevM('2026-11')).toBe('2026-10');
  });
  it('现金和 PayPay 余额不是信用卡,其他都是', () => {
    expect(isCredit('cash')).toBe(false);
    expect(isCredit('paypay')).toBe(false);
    expect(isCredit('card')).toBe(true);
    expect(isCredit('rakuten')).toBe(true);
  });
  it('账单月份:有 bm 用 bm,否则用消费日期所在月', () => {
    expect(bmOf(tx(1, 'card', '2026-10-31', { bm: '2026-11' }))).toBe('2026-11');
    expect(bmOf(tx(1, 'card', '2026-10-31'))).toBe('2026-10');
  });
});

describe('钱包现金 walletNow', () => {
  it('没设钱包时是 0', () => {
    expect(walletNowOf(led([tx(500, 'cash', '2026-11-12')], assets()))).toBe(0);
  });
  it('只减「现金」支付、且晚于填写日期的消费;填写当天的只减没被排除的', () => {
    const a = tx(500, 'cash', '2026-11-10'), exd = tx(400, 'cash', '2026-11-10');
    const D = [
      a, exd,
      tx(300, 'cash', '2026-11-12'), // 之后:减
      tx(999, 'cash', '2026-11-09'), // 之前:不减
      tx(700, 'paypay', '2026-11-12'), // 不是现金:不减
    ];
    const A = assets({ cashW: { val: 10000, upd: '2026-11-10', ex: [exd.id] } });
    expect(walletNowOf(led(D, A))).toBe(10000 - 500 - 300);
  });
});

describe('收支和资产', () => {
  it('flow 只统计起算日(含)之后的收入和支出', () => {
    const A = assets({ start: '2026-11-01', inc: [{ id: 'i1', amt: 300000, method: '', date: '2026-11-05' }, { id: 'i2', amt: 9, method: '', date: '2026-10-31' }] });
    const D = [tx(20000, 'cash', '2026-11-02'), tx(5000, 'cash', '2026-10-31')];
    expect(flowOf(led(D, A))).toEqual({ i: 300000, o: 20000 });
  });
  it('投资资产是各项之和', () => {
    expect(stockOf(led([], assets({ assets: [{ name: 'a', val: 100000 }, { name: 'b', val: 50000 }] })))).toBe(150000);
  });
});

describe('还没扣款的信用卡 unpaidCard', () => {
  const D = [
    tx(3000, 'card', '2026-10-03'), tx(2000, 'card', '2026-10-20'),
    tx(1500, 'rakuten', '2026-10-15'),
    tx(800, 'other', '2026-10-10'), // 其他信用卡
    tx(9999, 'paypay', '2026-10-12'), // 不是信用卡
    tx(400, 'card', '2026-11-05'), // 截图当天之前、本月:还没扣
    tx(600, 'card', '2026-11-25'), // 截图之后:还没扣
  ];

  it('没有截图日期时是空', () => {
    expect(unpaidCardOf(led(D, assets()), null, yen)).toEqual({ items: [], v: 0 });
  });

  it('27 日之前:上月各张卡 + 其他卡 + 本月信用卡都要减', () => {
    const r = unpaidCardOf(led(D, assets()), '2026-11-20', yen);
    expect(r.items.map((i) => [i.nm, i.v])).toEqual([['PayPay卡', 5000], ['乐天卡', 1500], ['其他卡', 800], ['本月信用卡', 1000]]);
    expect(r.v).toBe(8300);
    expect(r.items[0].sub).toBe('本月27日扣款');
  });

  it('27 日及以后:上月的已经扣走了,只剩本月的', () => {
    const r = unpaidCardOf(led([...D, tx(100, 'card', '2026-11-28')], assets()), '2026-11-27', yen);
    expect(r.items.map((i) => i.nm)).toEqual(['本月信用卡']);
    expect(r.v).toBe(400 + 600 + 100);
  });

  it('账单金额和记账一致:标「一致」,不标红', () => {
    const A = assets({ bills: { ppc: { val: 5000, pay: '2026-11-27' } } });
    const it0 = unpaidCardOf(led(D, A), '2026-11-20', yen).items[0];
    expect(it0.sub).toBe('账单 ¥5000 · 一致');
    expect(it0.bad).toBe(false);
  });

  it('账单比记账少:提示差额并标红(多记了)', () => {
    const A = assets({ bills: { ppc: { val: 4800, pay: '2026-11-27' } } });
    const it0 = unpaidCardOf(led(D, A), '2026-11-20', yen).items[0];
    expect(it0.df).toBe(200);
    expect(it0.sub).toBe('账单 ¥4800 · 差 +¥200');
    expect(it0.bad).toBe(true);
  });

  it('不是这个月扣款的账单不参与对照', () => {
    const A = assets({ bills: { ppc: { val: 1, pay: '2026-12-27' } } });
    expect(unpaidCardOf(led(D, A), '2026-11-20', yen).items[0].bill).toBeNull();
  });

  it('利用日在上月、晚入账进下月账单的(bm),算在下月', () => {
    const late = tx(700, 'card', '2026-10-31', { bm: '2026-11' });
    const r = unpaidCardOf(led([late], assets()), '2026-11-20', yen);
    expect(r.items.map((i) => i.nm)).toEqual(['本月信用卡']); // 不在上月的 PayPay卡 里
    expect(r.v).toBe(700);
  });
});

describe('现金 cashNow', () => {
  const D = [
    tx(3000, 'card', '2026-10-05'), // 上月信用卡
    tx(400, 'card', '2026-11-05'), // 本月信用卡
    tx(1000, 'cash', '2026-11-22'),
    tx(777, 'paypay', '2026-11-22'),
  ];
  const inc = [
    { id: 'a', amt: 99999, method: '', date: '2026-11-10' }, // 截图之前:不再算
    { id: 'b', amt: 50000, method: '', date: '2026-11-25' }, // 截图之后:算
  ];

  it('没有任何截图:起算余额 + 收入 − 支出', () => {
    const A = assets({ cash: 100000, inc: [{ id: 'i', amt: 300000, method: '', date: '2026-11-05' }] });
    expect(cashNowOf(led([tx(20000, 'cash', '2026-11-02'), tx(5000, 'cash', '2026-10-31')], A), yen)).toBe(380000);
  });

  it('只有ゆうちょ截图:截图余额 − 没扣的信用卡 − 截图后的现金消费 + 截图后的收入', () => {
    const A = assets({ inc, cashSS: { val: 500000, upd: '2026-11-20' } });
    expect(cashNowOf(led(D, A), yen)).toBe(500000 - (3000 + 400) - 1000 + 50000);
  });

  it('再加 PayPay 余额截图:减去截图后的 PayPay 消费', () => {
    const A = assets({ inc, cashSS: { val: 500000, upd: '2026-11-20' }, cashPP: { val: 20000, upd: '2026-11-21' } });
    expect(cashNowOf(led(D, A), yen)).toBe(545600 + 20000 - 777);
  });

  it('PayPay 收到的钱(ref 以 pp: 开头)进 PayPay残高,不重复算进ゆうちょ', () => {
    const pin = { id: 'p', amt: 74000, method: '', date: '2026-11-25', ref: 'pp:123' };
    const A = assets({ inc: [pin], cashSS: { val: 500000, upd: '2026-11-20' }, cashPP: { val: 74000, upd: '2026-11-25' } });
    // PayPay 截图当天收到的,已经在截图余额里:只算一次
    expect(cashNowOf(led([], A), yen)).toBe(500000 + 74000);
    // PayPay 截图之后才收到的:加进 PayPay 这一边,ゆうちょ那边不加
    const B = assets({ inc: [{ ...pin, date: '2026-11-26' }], cashSS: { val: 500000, upd: '2026-11-20' }, cashPP: { val: 1000, upd: '2026-11-25' } });
    expect(cashNowOf(led([], B), yen)).toBe(500000 + 1000 + 74000);
    // 没有 PayPay 截图时,仍按原来加在ゆうちょ里
    const C = assets({ inc: [pin], cashSS: { val: 500000, upd: '2026-11-20' } });
    expect(cashNowOf(led([], C), yen)).toBe(500000 + 74000);
  });

  it('设了钱包现金:现金消费改从钱包里减,不再从ゆうちょ减', () => {
    const A = assets({ inc, cashSS: { val: 500000, upd: '2026-11-20' }, cashW: { val: 10000, upd: '2026-11-18' } });
    expect(cashNowOf(led(D, A), yen)).toBe(500000 - 3400 + 50000 + (10000 - 1000));
  });

  it('总资产 = 投资 + 现金', () => {
    const A = assets({ cash: 100000, assets: [{ name: 'x', val: 150000 }] });
    expect(totalOf(led([], A), yen)).toBe(250000);
  });
});

describe('补记钱包现金(更新当天、更新之前花的)', () => {
  it('把补记的那笔放进 ex 后不会被再扣一次', () => {
    const old = tx(300, 'cash', '2026-11-30');
    const A = assets({ cashW: { val: 5000, upd: '2026-11-30', ex: [old.id] } });
    const late = tx(700, 'cash', '2026-11-30');
    expect(walletNowOf(led([old, late], A))).toBe(4300);
    A.cashW!.ex!.push(late.id);
    expect(walletNowOf(led([old, late], A))).toBe(5000);
  });
});

describe('代购回款:收到现金 / 转入ゆうちょ', () => {
  it('收到现金加进钱包,不加进ゆうちょ', () => {
    const A = assets({
      cashSS: { val: 100000, upd: '2026-11-30' },
      cashW: { val: 5000, upd: '2026-11-30', ex: [] },
      inc: [
        { id: 1, amt: 2000, method: '', date: '2026-12-01', px: 1, dst: 'cash' } as Tx,
        { id: 2, amt: 3000, method: '', date: '2026-12-01', px: 1 } as Tx,
      ],
    });
    const L = led([], A);
    expect(walletNowOf(L)).toBe(7000);
    expect(cashNowOf(L, yen)).toBe(100000 + 3000 + 7000);
  });
  it('更新钱包现金当天、更新前就收到的,放进 ex 后不重复加', () => {
    const A = assets({
      cashW: { val: 5000, upd: '2026-11-30', ex: [9] },
      inc: [{ id: 9, amt: 2000, method: '', date: '2026-11-30', dst: 'cash' } as Tx],
    });
    expect(walletNowOf(led([], A))).toBe(5000);
  });
});

describe('银行支付方式', () => {
  it('银行不是信用卡', () => {
    expect(isCredit('bank')).toBe(false);
  });
  it('截图之后用银行花的钱从ゆうちょ里扣,不动钱包现金', () => {
    const A = assets({
      cashSS: { val: 100000, upd: '2026-11-30' },
      cashW: { val: 5000, upd: '2026-11-30', ex: [] },
    });
    const D = [tx(2000, 'bank', '2026-12-01'), tx(1000, 'bank', '2026-11-30')];
    const L = led(D, A);
    expect(walletNowOf(L)).toBe(5000);
    expect(cashNowOf(L, yen)).toBe(100000 - 2000 + 5000);
  });
  it('没设钱包现金时,现金和银行都从ゆうちょ扣', () => {
    const A = assets({ cashSS: { val: 100000, upd: '2026-11-30' } });
    const L = led([tx(2000, 'bank', '2026-12-01'), tx(500, 'cash', '2026-12-01')], A);
    expect(cashNowOf(L, yen)).toBe(100000 - 2500);
  });
});

describe('较昨天:新增信用卡', () => {
  it('只算昨天之后刷的信用卡,不算现金、PayPay余额和之前的', () => {
    const D = [
      tx(500, 'card', '2026-12-07'), // 昨天:不算
      tx(942, 'card', '2026-12-08'),
      tx(545, 'rakuten', '2026-12-08'),
      tx(35955, 'paypay', '2026-12-08'), // PayPay余额:不算
      tx(100, 'cash', '2026-12-08'),
    ];
    expect(newCardSinceOf(led(D, assets()), '2026-12-07', '2026-12-08')).toBe(1487);
  });
});

describe('储蓄目标已存', () => {
  const inc = (amt: number, date: string, extra = {}) => ({ id: ++seq, amt, date, ...extra });
  it('只算起算日之后的收入减支出,不含代购收入、搬家花销,不看投资', () => {
    const D = [
      tx(30000, 'card', '2026-12-02'),
      tx(408600, 'bank', '2026-12-04', { note: '租房初期费用' }), // 搬家花销:不扣
      tx(9999, 'card', '2026-11-20'), // 起算日之前:不算
    ];
    const A = assets({ inc: [inc(370000, '2026-12-31'), inc(36500, '2026-12-08', { px: 1 }), inc(5000, '2026-11-30')] });
    const own = (x: Tx) => x.cat !== '代购';
    expect(savedSinceOf(led(D, A), '2026-12-01', '2026-12-31', own, (x) => !x.px)).toBe(340000);
  });
  it('还没发工资时是负数', () => {
    expect(savedSinceOf(led([tx(1000, 'card', '2026-12-02')], assets()), '2026-12-01', '2026-12-08')).toBe(-1000);
  });
});

describe('搬家花销识别(月度预算不算它)', () => {
  it('订金、初期费用算搬家;房租和日常消费不算', () => {
    expect(MOVE_RE.test('房租订金')).toBe(true);
    expect(MOVE_RE.test('租房初期费用')).toBe(true);
    expect(MOVE_RE.test('引っ越し業者')).toBe(true);
    expect(MOVE_RE.test('房租')).toBe(false);
    expect(MOVE_RE.test('家賃')).toBe(false);
    expect(MOVE_RE.test('コープみらい')).toBe(false);
  });
});

import { reconPayPay, reconBank, reconAsset, billsDue, isOneOff } from '../src/core/checks';
describe('截图对账', () => {
  const inc = (amt: number, date: string, ref: string) => ({ id: ++seq, amt, date, ref, method: '' });
  it('PayPay:残高多扣了一笔被记成信用卡的付款 → 提示,并找出嫌疑那笔', () => {
    const yahoo = tx(35955, 'card', '2026-12-08', { note: 'Yahoo!ショッピング' });
    const D = [yahoo, tx(942, 'card', '2026-12-08')];
    const A = assets({ inc: [inc(36500, '2026-12-08', 'pp:1') as never] });
    const r = reconPayPay(led(D, A), { val: 41358, upd: '2026-12-07' }, { val: 41903, upd: '2026-12-08' });
    expect(r?.actual).toBe(545);
    expect(r?.expected).toBe(36500);
    expect(r?.diff).toBe(-35955);
    expect(r?.suspects).toEqual([yahoo.id]);
  });
  it('PayPay:记对了就没有差额', () => {
    const D = [tx(35955, 'paypay', '2026-12-08')];
    const A = assets({ inc: [inc(36500, '2026-12-08', 'pp:1') as never] });
    expect(reconPayPay(led(D, A), { val: 41358, upd: '2026-12-07' }, { val: 41903, upd: '2026-12-08' })?.diff).toBe(0);
  });
  it('ゆうちょ:跨过 27 日不检查;没跨过则按收入减银行支出推算', () => {
    const D = [tx(408600, 'bank', '2026-12-04')];
    const old = { val: 873333, upd: '2026-12-02' }, neu = { val: 464733, upd: '2026-12-04' };
    expect(reconBank(led(D, assets()), old, neu, true)?.diff).toBe(0);
    expect(reconBank(led(D, assets()), { val: 1, upd: '2026-11-26' }, { val: 1, upd: '2026-11-28' }, true)).toBeNull();
  });
  it('投资读错:归零、一天变化超 20%', () => {
    expect(reconAsset(100000, 0)).toBe('zero');
    expect(reconAsset(100000, 75000)).toBe('jump');
    expect(reconAsset(100000, 95000)).toBeNull();
    expect(reconAsset(0, 5000)).toBeNull();
  });
  it('信用卡账单提醒:20~26 日,本月账单还没截图才提醒', () => {
    const keys: [string, string][] = [['ppc', 'PayPay卡'], ['rkc', '乐天卡']];
    const b = { ppc: { val: 1, pay: '2026-12-27', upd: '2026-12-07' }, rkc: { val: 2, pay: '2026-11-27', upd: '2026-11-21' } };
    expect(billsDue('2026-12-09', b, keys)).toEqual([]);
    expect(billsDue('2026-12-22', b, keys).map((x) => x.key)).toEqual(['rkc']);
    expect(billsDue('2026-12-27', b, keys)).toEqual([]);
  });
  it('一次性花销:勾选或备注关键词', () => {
    expect(isOneOff({ once: true, note: '电视' })).toBe(true);
    expect(isOneOff({ note: '房租订金' })).toBe(true);
    expect(isOneOff({ note: '房租' })).toBe(false);
    expect(isOneOff({ once: false, note: '订金' })).toBe(false);
  });
});

describe('ゆうちょ → PayPay 充值(转移)', () => {
  const xf = [{ id: 'x1', amt: 10114, method: 'bank', date: '2026-12-20', ref: 'pp:c1' }, { id: 'x2', amt: 4901, method: 'bank', date: '2026-12-19', ref: 'pp:c2' }];
  it('两边的截图都在充值之前:ゆうちょ减、PayPay加,总数不变', () => {
    const A = assets({ cashSS: { val: 500000, upd: '2026-12-17' }, cashPP: { val: 1000, upd: '2026-12-17' }, xf });
    expect(cashNowOf(led([], A), yen)).toBe(500000 + 1000);
  });
  it('只有ゆうちょ截图在充值之前:总数少了充值额(钱在PayPay里,等PayPay截图才算)', () => {
    const A = assets({ cashSS: { val: 500000, upd: '2026-12-17' }, cashPP: { val: 1000, upd: '2026-12-21' }, xf });
    expect(cashNowOf(led([], A), yen)).toBe(500000 - 15015 + 1000);
  });
  it('对账:有充值记录,ゆうちょ和 PayPay 的差额都变成 0', () => {
    const D = [tx(4901, 'paypay', '2026-12-19', { ref: 'pp:p1' })];
    const A = assets({ xf });
    const pp = reconPayPay(led(D, A), { val: 100, upd: '2026-12-18' }, { val: 100 + 15015 - 4901, upd: '2026-12-22' });
    expect(pp?.diff).toBe(0);
    const bk = reconBank(led([], A), { val: 500000, upd: '2026-12-17' }, { val: 500000 - 15015, upd: '2026-12-22' }, false);
    expect(bk?.diff).toBe(0);
  });
});
