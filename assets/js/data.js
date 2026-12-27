// ==================== DATA ====================
// Format: [hiragana, katakana, romaji, exHira, exHiraRomaji, exHiraIndo, exKata, exKataRomaji, exKataIndo, tip]
const BASIC_ROWS = [
  { label: 'Vokal', items: [
    ['あ','ア','a','あめ','ame','hujan','アイス','aisu','es krim','Bunyi "a" seperti pada kata "apa".'],
    ['い','イ','i','いぬ','inu','anjing','インク','inku','tinta','Bunyi "i" seperti pada kata "ikan".'],
    ['う','ウ','u','うみ','umi','laut','ウール','uuru','wol','Bunyi "u" ringan tanpa memonyongkan bibir terlalu maju.'],
    ['え','エ','e','えき','eki','stasiun','エプロン','epuron','celemek','Bunyi "e" tegas seperti pada kata "enak".'],
    ['お','オ','o','おちゃ','ocha','teh','オレンジ','orenji','jeruk','Bunyi "o" bulat seperti pada kata "obat".']
  ]},
  { label: 'K', items: [
    ['か','カ','ka','かさ','kasa','payung','カメラ','kamera','kamera','K + a.'],
    ['き','キ','ki','きつね','kitsune','rubah','キウイ','kiui','kiwi','K + i.'],
    ['く','ク','ku','くも','kumo','awan','クッキー','kukkii','kue kering','K + u.'],
    ['け','ケ','ke','けむし','kemushi','ulat','ケーキ','keeki','kue','K + e.'],
    ['こ','コ','ko','こども','kodomo','anak','コーヒー','koohii','kopi','K + o.']
  ]},
  { label: 'S', items: [
    ['さ','サ','sa','さくら','sakura','bunga sakura','サラダ','sarada','salad','S + a.'],
    ['し','シ','shi','しろ','shiro','putih','シャツ','shatsu','kemeja','Dibaca lembut seperti "syi" (bukan "si").'],
    ['す','ス','su','すし','sushi','sushi','スープ','suupu','sup','S + u ringan.'],
    ['せ','セ','se','せかい','sekai','dunia','セーター','seetaa','sweter','S + e.'],
    ['そ','ソ','so','そら','sora','langit','ソファ','sofa','sofa','S + o.']
  ]},
  { label: 'T', items: [
    ['た','タ','ta','たまご','tamago','telur','タクシー','takushii','taksi','T + a.'],
    ['ち','チ','chi','ちず','chizu','peta','チーズ','chiizu','keju','Dibaca "ci" seperti pada kata "cinta".'],
    ['つ','ツ','tsu','つき','tsuki','bulan','ツアー','tsuaa','tur','Gabungan bunyi "ts" + "u".'],
    ['て','テ','te','てがみ','tegami','surat','テレビ','terebi','televisi','T + e.'],
    ['と','ト','to','とり','tori','burung','トマト','tomato','tomat','T + o.']
  ]},
  { label: 'N', items: [
    ['な','ナ','na','なつ','natsu','musim panas','ナイフ','naifu','pisau','N + a.'],
    ['に','ニ','ni','にじ','niji','pelangi','ニュース','nyuusu','berita','N + i.'],
    ['ぬ','ヌ','nu','ぬの','nuno','kain','ヌードル','nuudoru','mi','N + u.'],
    ['ね','ネ','ne','ねこ','neko','kucing','ネクタイ','nekutai','dasi','N + e.'],
    ['の','ノ','no','のり','nori','rumput laut','ノート','nooto','buku catatan','N + o.']
  ]},
  { label: 'H', items: [
    ['は','ハ','ha','はな','hana','bunga','ハンカチ','hankachi','sapu tangan','Sebagai partikel kalimat dibaca "wa".'],
    ['ひ','ヒ','hi','ひこうき','hikouki','pesawat','ヒント','hinto','petunjuk','H + i.'],
    ['ふ','フ','fu','ふね','fune','kapal','フルーツ','furuutsu','buah','Tiupan lembut di antara "hu" dan "fu".'],
    ['へ','ヘ','he','へや','heya','kamar','ヘルメット','herumetto','helm','Sebagai partikel arah dibaca "e".'],
    ['ほ','ホ','ho','ほし','hoshi','bintang','ホテル','hoteru','hotel','H + o.']
  ]},
  { label: 'M', items: [
    ['ま','マ','ma','まど','mado','jendela','マンゴー','mangoo','mangga','M + a.'],
    ['み','ミ','mi','みず','mizu','air','ミルク','miruku','susu','M + i.'],
    ['む','ム','mu','むし','mushi','serangga','ムーン','muun','bulan','M + u.'],
    ['め','メ','me','めがね','megane','kacamata','メモ','memo','catatan','M + e.'],
    ['も','モ','mo','もり','mori','hutan','モデル','moderu','model','M + o.']
  ]},
  { label: 'Y', items: [
    ['や','ヤ','ya','やま','yama','gunung','ヤクルト','yakuruto','yakult','Y + a.'],
    null,
    ['ゆ','ユ','yu','ゆき','yuki','salju','ユニーク','yuniiku','unik','Y + u.'],
    null,
    ['よ','ヨ','yo','よる','yoru','malam','ヨガ','yoga','yoga','Y + o.']
  ]},
  { label: 'R', items: [
    ['ら','ラ','ra','らいおん','raion','singa','ラジオ','rajio','radio','Sentuhan ringan lidah di antara R dan L.'],
    ['り','リ','ri','りんご','ringo','apel','リボン','ribon','pita','R/L + i.'],
    ['る','ル','ru','るす','rusu','tidak di rumah','ルール','ruuru','aturan','R/L + u.'],
    ['れ','レ','re','れもん','remon','lemon','レモン','remon','lemon','R/L + e.'],
    ['ろ','ロ','ro','ろく','roku','enam','ロボット','robotto','robot','R/L + o.']
  ]},
  { label: 'W & N', items: [
    ['わ','ワ','wa','わたし','watashi','saya','ワイン','wain','anggur','W + a.'],
    null,
    null,
    null,
    ['を','ヲ','wo','ほんをよむ','hon wo yomu','membaca buku','ヲタク','wotaku','otaku','Biasanya dipakai sebagai partikel objek dan dibaca "o".']
  ]},
  { label: 'N (akhir)', items: [
    ['ん','ン','n','さんぽ','sanpo','jalan santai','パン','pan','roti','Huruf konsonan tunggal di akhir suku kata.'],
    null, null, null, null
  ]}
];

const DAKUTEN_ROWS = [
  { label: 'G', items: [
    ['が','ガ','ga','がっこう','gakkou','sekolah','ガラス','garasu','kaca','K dengan tanda tenten (゛).'],
    ['ぎ','ギ','gi','ぎんこう','ginkou','bank','ギター','gitaa','gitar','K + tenten menjadi G.'],
    ['ぐ','グ','gu','ぐんて','gunte','sarung tangan','グラス','gurasu','gelas','K + tenten menjadi G.'],
    ['げ','ゲ','ge','げんき','genki','sehat/semangat','ゲーム','geemu','gim','K + tenten menjadi G.'],
    ['ご','ゴ','go','ごはん','gohan','nasi','ゴルフ','gorufu','golf','K + tenten menjadi G.']
  ]},
  { label: 'Z', items: [
    ['ざ','ザ','za','ざっし','zasshi','majalah','ザリガニ','zarigani','lobster air tawar','S + tenten menjadi Z.'],
    ['じ','ジ','ji','じかん','jikan','waktu','ジーンズ','jiinzu','jins','Dibaca "ji".'],
    ['ず','ズ','zu','ずぼん','zubon','celana','ズッキーニ','zukkiini','zukini','Dibaca "zu".'],
    ['ぜ','ゼ','ze','ぜんぶ','zenbu','semua','ゼロ','zero','nol','S + tenten menjadi Z.'],
    ['ぞ','ゾ','zo','ぞう','zou','gajah','ゾーン','zoon','zona','S + tenten menjadi Z.']
  ]},
  { label: 'D', items: [
    ['だ','ダ','da','だいがく','daigaku','universitas','ダンス','dansu','tarian','T + tenten menjadi D.'],
    ['ぢ','ヂ','ji','はなぢ','hanaji','mimisan','ヂ','ji','(jarang dipakai)','Bunyinya sama dengan じ (ji), jarang dipakai.'],
    ['づ','ヅ','zu','つづく','tsuzuku','berlanjut','ヅ','zu','(jarang dipakai)','Bunyinya sama dengan ず (zu), jarang dipakai.'],
    ['で','デ','de','でんしゃ','densha','kereta','デザイン','dezain','desain','T + tenten menjadi D.'],
    ['ど','ド','do','どあ','doa','pintu','ドア','doa','pintu','T + tenten menjadi D.']
  ]},
  { label: 'B', items: [
    ['ば','バ','ba','ばなな','banana','pisang','バス','basu','bus','H + tenten menjadi B.'],
    ['び','ビ','bi','びょういん','byouin','rumah sakit','ビール','biiru','bir','H + tenten menjadi B.'],
    ['ぶ','ブ','bu','ぶどう','budou','anggur','ブラシ','burashi','sikat','H + tenten menjadi B.'],
    ['べ','ベ','be','べんきょう','benkyou','belajar','ベッド','beddo','tempat tidur','H + tenten menjadi B.'],
    ['ぼ','ボ','bo','ぼうし','boushi','topi','ボール','booru','bola','H + tenten menjadi B.']
  ]},
  { label: 'P', items: [
    ['ぱ','パ','pa','ぱん','pan','roti','パンダ','panda','panda','H + maru (゜) menjadi P.'],
    ['ぴ','ピ','pi','ぴあの','piano','piano','ピアノ','piano','piano','H + maru menjadi P.'],
    ['ぷ','プ','pu','ぷりん','purin','puding','プール','puuru','kolam renang','H + maru menjadi P.'],
    ['ぺ','ペ','pe','ぺん','pen','pena','ペン','pen','pena','H + maru menjadi P.'],
    ['ぽ','ポ','po','ぽけっと','poketto','saku','ポスト','posuto','kotak pos','H + maru menjadi P.']
  ]}
];

function buildFlatList(rows) {
  const list = [];
  rows.forEach(row => {
    row.items.forEach(item => {
      if (!item) return;
      list.push({
        hira: item[0], kata: item[1], romaji: item[2],
        exHira: item[3], exHiraRomaji: item[4], exHiraIndo: item[5],
        exKata: item[6], exKataRomaji: item[7], exKataIndo: item[8],
        tip: item[9]
      });
    });
  });
  return list;
}

const BASIC_LIST = buildFlatList(BASIC_ROWS);
const DAKUTEN_LIST = buildFlatList(DAKUTEN_ROWS);
const ALL_LIST = BASIC_LIST.concat(DAKUTEN_LIST);
