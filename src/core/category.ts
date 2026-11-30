/* 分类猜测:根据商家名/备注猜一个分类。
   优先级:投资类商家 → 你以前记过的相似备注 → 关键词表。纯函数,不碰 DOM 和全局变量。 */

export interface CatTx { id: number; note?: string; cat?: string }

/* 关键词表:分类名 → 匹配商家名的正则 */
export const KW: Record<string, RegExp> = {
 '餐饮':/餐|饭|飯|厨|食|料理|焼肉|寿司|すし|うどん|そば|カレー|バーガー|ピザ|中華|定食|デリ|コープ|ソムオー|レストラン|キッチン|[ヘへ]ジャンク|五右衛門|セブン|ローソン|ファミリーマート|ファミマ|マクド|マック|吉野家|すき家|スキヤ|松屋|サイゼリヤ|ガスト|コメダ|ドトール|スタバ|スターバックス|カフェ|ラーメン|食堂|居酒屋|弁当|パン|ベーカリー|丼|とんかつ|かつや|唐揚|からあげ|餃子|ぎょうざ|鳥貴族|焼鳥|やきとり|ホルモン|しゃぶ|お好み|たこ焼|鉄板|ステーキ|グリル|ビストロ|トラットリア|ダイニング|酒場|ビアホール|珈琲|喫茶|COFFEE|CAFE|CAFFE|BAKERY|DINING|KITCHEN|RESTAURANT|BURGER|PIZZA|SUSHI|RAMEN|マクドナルド|モスバーガー|ケンタッキー|KFC|ロッテリア|フレッシュネス|バーガーキング|サブウェイ|SUBWAY|ミスタードーナツ|ミスド|クリスピー|サーティワン|ゴンチャ|タリーズ|TULLY|エクセルシオール|ベローチェ|星乃珈琲|プロント|ルノアール|なか卯|はなまる|丸亀|天下一品|一蘭|一風堂|日高屋|幸楽苑|リンガーハット|大戸屋|やよい軒|てんや|松のや|CoCo壱|ココイチ|ココス|ジョナサン|バーミヤン|夢庵|デニーズ|ロイヤルホスト|びっくりドンキー|いきなり!?ステーキ|スシロー|くら寿司|はま寿司|かっぱ寿司|王将|ほっともっと|オリジン弁当|ミニストップ|デイリーヤマザキ|NEWDAYS|ニューデイズ|セイコーマート|成城石井|まいばすけっと|ウーバーイーツ|UBER ?EATS|出前館|Wolt|フードコート|ドミノ|ピザーラ|ピザハット|銀だこ|ペッパーランチ|牛角|温野菜|焼肉ライク|叙々苑|磯丸|塚田農場|魚民|白木屋|笑笑|和民|串カツ|海鮮|ビュッフェ|バイキング/i,
 '日用品':/ドン・?キ|MEGAドン|ダイソー|ドラッグ|マツモトキヨシ|マツキヨ|ウエルシア|ニトリ|セリア|スーパー/,
 '交通':/JR|Suica|京成|スカイライナ|スイカ|PASMO|ICOCA|メトロ|電車|駅|新幹線|バス|タクシー|TAXI|UBER(?! ?EATS)|DIDI|GO タクシー|ガソリン|ENEOS|出光|コスモ石油|\bETC\b|高速|交通|航空|\bANA\b|\bJAL\b|PEACH|ジェットスター|ZIPAIR|AIRLINE|AIRWAYS/i,
 '购物':/Yahoo|Amazon|アマゾン|楽天(?!モバイル)|ユニクロ|ZOZO|ヨドバシ|ビックカメラ|OLIVE ?YOUNG/i,
 '娱乐':/歌広場|映画|ゲーム|Netflix|Spotify|カラオケ|APPLE COM BILL|ICLOUD/i,
 '居住':/家賃|電気|ガス|水道|NTT|ドコモ|ソフトバンク|楽天モバイル/,
 '医疗':/病院|クリニック|薬局|歯科/,
 /* 下面两个是自定义分类,只有你建了同名分类才会用到 */
 '学习':/英会話|イングリ|ゴガツコウ|語学|語学校|HELLOTALK|UDEMY|DUOLINGO|スクール/i,
 '旅游':/AGODA|アゴダ|TRIP\.COM|BOOKING\.COM|EXPEDIA|ホテル|HOTEL|旅館|\bOTA\b|空港|クウコウ|利用国(?!JPN)|GRAB|SOUVENIR/i};

/* 买加密货币、往证券账户入金 = 投资,不算消费 */
export const INV_CAT='投资';
export const INVRE=/バイナンス|BINANCE|ビットフライヤー|BITFLYER|コインチェック|COINCHECK|GMOコイン|ビットバンク|BITBANK|SBI ?VC|楽天証券|SBI証券|PAYPAY証券|マネックス証券|松井証券|MOOMOO/i;

export function guessCat(s: string | null | undefined, history: CatTx[], cats: readonly string[]): string | null {
  s = (s || '').normalize('NFKC').trim();
  if (!s) return null;
  if (INVRE.test(s)) return INV_CAT;
  const h = history.slice().sort((p, q) => q.id - p.id).find(
    (x) => x.note && x.cat !== '其他' && (x.note === s || ((s as string).length >= 2 && (x.note.includes(s as string) || (s as string).includes(x.note)))),
  );
  if (h) return h.cat as string;
  const s2 = s.replace(/[・･\s\-－]/g, '');
  for (const c in KW) if ((KW[c].test(s) || KW[c].test(s2)) && cats.includes(c)) return c;
  return null;
}
