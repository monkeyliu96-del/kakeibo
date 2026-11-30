import { describe, it, expect } from 'vitest';
import { parseCSV } from '../src/core/csv';

describe('parseCSV', () => {
  it('基本的逗号和换行', () => {
    expect(parseCSV('a,b,c\n1,2,3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]);
  });

  it('兼容 \\r\\n 和单独的 \\r', () => {
    expect(parseCSV('a,b\r\n1,2\r\n')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCSV('a,b\r1,2')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('引号里的逗号和换行属于字段内容', () => {
    expect(parseCSV('"x,y",z\n"line1\nline2",w')).toEqual([['x,y', 'z'], ['line1\nline2', 'w']]);
  });

  it('两个连续引号表示一个引号', () => {
    expect(parseCSV('"he said ""hi""",ok')).toEqual([['he said "hi"', 'ok']]);
  });

  it('跳过全空行,但保留有空字段的行', () => {
    expect(parseCSV('a\n\n\nb')).toEqual([['a'], ['b']]);
    expect(parseCSV(',\na,')).toEqual([['a', '']]);
  });

  it('空字符串返回空数组', () => {
    expect(parseCSV('')).toEqual([]);
  });

  it('日文内容原样保留', () => {
    expect(parseCSV('利用日,利用先\n2026/11/01,セブン')).toEqual([['利用日', '利用先'], ['2026/11/01', 'セブン']]);
  });
});
