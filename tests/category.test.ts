import { describe, it, expect } from 'vitest';
import { guessCat, INV_CAT, INVRE } from '../src/core/category';

const CATS = ['餐饮', '日用品', '交通', '购物', '娱乐', '居住', '医疗', '其他'];

describe('guessCat 分类猜测', () => {
  it('空输入返回 null', () => {
    expect(guessCat('', [], CATS)).toBeNull();
    expect(guessCat('   ', [], CATS)).toBeNull();
    expect(guessCat(null, [], CATS)).toBeNull();
    expect(guessCat(undefined, [], CATS)).toBeNull();
  });

  it('用关键词表识别常见商家', () => {
    expect(guessCat('ダイソー 新宿店', [], CATS)).toBe('日用品');
    expect(guessCat('JR東日本', [], CATS)).toBe('交通');
    expect(guessCat('Amazon.co.jp', [], CATS)).toBe('购物');
    expect(guessCat('家賃', [], CATS)).toBe('居住');
    expect(guessCat('○○クリニック', [], CATS)).toBe('医疗');
  });

  it('全角、半角差异会先做 NFKC 归一化', () => {
    expect(guessCat('ＡＭＡＺＯＮ', [], CATS)).toBe('购物');
  });

  it('去掉空格、中点、连字符后再匹配一次', () => {
    expect(guessCat('ドン キ', [], CATS)).toBe('日用品');
  });

  it('楽天モバイル 算居住,不算购物(负向预查)', () => {
    expect(guessCat('楽天モバイル', [], CATS)).toBe('居住');
    expect(guessCat('楽天市場', [], CATS)).toBe('购物');
  });

  it('自定义分类只有用户建了同名分类才会命中', () => {
    expect(guessCat('UDEMY', [], CATS)).toBeNull();
    expect(guessCat('UDEMY', [], [...CATS, '学习'])).toBe('学习');
  });

  it('投资类商家优先于一切,即使用户没有「投资」分类', () => {
    expect(guessCat('バイナンス', [], CATS)).toBe(INV_CAT);
    expect(guessCat('SBI証券', [], CATS)).toBe(INV_CAT);
    expect(INVRE.test('binance')).toBe(true);
  });

  it('以前记过的相同备注优先于关键词表', () => {
    const hist = [{ id: 1, note: 'ダイソー', cat: '娱乐' }];
    expect(guessCat('ダイソー', hist, CATS)).toBe('娱乐');
  });

  it('备注互相包含(长度 ≥ 2)也算命中', () => {
    const hist = [{ id: 1, note: '田中商店', cat: '餐饮' }];
    expect(guessCat('田中', hist, CATS)).toBe('餐饮');
    expect(guessCat('田中商店 渋谷', hist, CATS)).toBe('餐饮');
  });

  it('只有 1 个字时不做包含匹配', () => {
    const hist = [{ id: 1, note: '田中商店', cat: '餐饮' }];
    expect(guessCat('田', hist, CATS)).toBeNull();
  });

  it('历史里分类是「其他」的不参考', () => {
    const hist = [{ id: 1, note: '謎の店', cat: '其他' }];
    expect(guessCat('謎の店', hist, CATS)).toBeNull();
  });

  it('多条历史时用最新的(id 最大)', () => {
    const hist = [
      { id: 1, note: 'まるや', cat: '餐饮' },
      { id: 9, note: 'まるや', cat: '日用品' },
    ];
    expect(guessCat('まるや', hist, CATS)).toBe('日用品');
  });

  it('不改动传入的历史数组顺序', () => {
    const hist = [{ id: 1, note: 'a店', cat: '餐饮' }, { id: 5, note: 'b店', cat: '交通' }];
    guessCat('b店', hist, CATS);
    expect(hist.map((h) => h.id)).toEqual([1, 5]);
  });
});
