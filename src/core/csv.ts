/* 解析 CSV 文本(支持引号包裹、引号转义、\r\n 换行),跳过全空行。纯函数。 */
export const parseCSV = (t: string): string[][] => {
  const rows: string[][] = [];
  let r: string[] = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; }
      else c += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { r.push(c); c = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++;
      r.push(c); c = '';
      if (r.some((x) => x !== '')) rows.push(r);
      r = [];
    } else c += ch;
  }
  r.push(c);
  if (r.some((x) => x !== '')) rows.push(r);
  return rows;
};
