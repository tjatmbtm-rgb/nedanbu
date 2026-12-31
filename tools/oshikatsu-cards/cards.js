/*!
 * アイカツ！アンコール 推し活カード帳 — カードデータ & 共通ロジック
 * 出典: 公式カードリスト https://dcd.aikatsu.com/encore/cardlist/ （2026-12-31 取得）
 * 収録: 公式掲載 242枚 = 通常 216枚 + パラレル 26枚（216コーデ／第1弾 97・第2弾 99・プロモ 46）
 * 画像: https://dcd.aikatsu.com/encore/images/cardlist/card/{code}.webp
 *
 * ■ 第3弾以降を足すとき
 *   このファイルの CARDS に同じ形の1行を足すだけです（series は "1"/"2"/"promo"/"3"）。
 *   n が通常カード、p がパラレル（無いコーデは null）。
 *   枚数はコーデの型番（k）ごとに [通常の枚数, パラレルの枚数] で保存します。
 */
(function () {
  'use strict';
  var IMG_BASE = 'https://dcd.aikatsu.com/encore/images/cardlist/card/';
  var SERIES = [
    { key: '1', label: '第1弾' },
    { key: '2', label: '第2弾' },
    { key: 'promo', label: 'プロモ' }
  ];
  var RARITY_RANK = { 'N': 1, 'R': 2, 'PR': 3, 'ER': 4, 'PR★': 5, 'ER★': 6 };
  var TYPE_CLASS = { 'キュート': 't-cute', 'クール': 't-cool', 'セクシー': 't-sexy', 'ポップ': 't-pop' };
  var CARDS = [
  {k:"E1-01",series:"1",name:"オーロラキスキャミソール",type:"キュート",brand:"エンジェリーシュガー",category:"トップス",ap:1100,n:{code:"E1-01_PR",rarity:"PR"},p:{code:"E1-01_PR_p1",rarity:"PR★"}},
  {k:"E1-02",series:"1",name:"オーロラキスドレープスカート",type:"キュート",brand:"エンジェリーシュガー",category:"ボトムス",ap:1000,n:{code:"E1-02_PR",rarity:"PR"},p:{code:"E1-02_PR_p1",rarity:"PR★"}},
  {k:"E1-03",series:"1",name:"オーロラキスバレエシューズ",type:"キュート",brand:"エンジェリーシュガー",category:"シューズ",ap:950,n:{code:"E1-03_PR",rarity:"PR"},p:{code:"E1-03_PR_p1",rarity:"PR★"}},
  {k:"E1-04",series:"1",name:"オーロラキスリボン",type:"キュート",brand:"エンジェリーシュガー",category:"アクセサリー",ap:600,n:{code:"E1-04_PR",rarity:"PR"},p:{code:"E1-04_PR_p1",rarity:"PR★"}},
  {k:"E1-05",series:"1",name:"アイスブルーフリルキャミソール",type:"キュート",brand:"エンジェリーシュガー",category:"トップス",ap:600,n:{code:"E1-05_R",rarity:"R"},p:null},
  {k:"E1-06",series:"1",name:"アイスブルーフリルパニエ",type:"キュート",brand:"エンジェリーシュガー",category:"ボトムス",ap:750,n:{code:"E1-06_R",rarity:"R"},p:null},
  {k:"E1-07",series:"1",name:"アイスブルーシューズ",type:"キュート",brand:"エンジェリーシュガー",category:"シューズ",ap:750,n:{code:"E1-07_R",rarity:"R"},p:null},
  {k:"E1-08",series:"1",name:"ジュエルつきパープルリボン",type:"キュート",brand:"ノーブランド",category:"アクセサリー",ap:450,n:{code:"E1-08_R",rarity:"R"},p:null},
  {k:"E1-09",series:"1",name:"小花柄イエローワンピ",type:"キュート",brand:"エンジェリーシュガー",category:"トップス&ボトムス",ap:1450,n:{code:"E1-09_R",rarity:"R"},p:null},
  {k:"E1-10",series:"1",name:"ドリーミースタートップス",type:"キュート",brand:"ドリーミークラウン",category:"トップス",ap:750,n:{code:"E1-10_R",rarity:"R"},p:null},
  {k:"E1-11",series:"1",name:"ドリーミースタースカート",type:"キュート",brand:"ドリーミークラウン",category:"ボトムス",ap:650,n:{code:"E1-11_R",rarity:"R"},p:null},
  {k:"E1-12",series:"1",name:"ドリーミースターパンプス",type:"キュート",brand:"ドリーミークラウン",category:"シューズ",ap:700,n:{code:"E1-12_R",rarity:"R"},p:null},
  {k:"E1-13",series:"1",name:"チャーミーリボントップス",type:"キュート",brand:"メープルリボン",category:"トップス",ap:650,n:{code:"E1-13_R",rarity:"R"},p:null},
  {k:"E1-14",series:"1",name:"チャーミーリボンスカート",type:"キュート",brand:"メープルリボン",category:"ボトムス",ap:700,n:{code:"E1-14_R",rarity:"R"},p:null},
  {k:"E1-15",series:"1",name:"チャーミーリボンサンダル",type:"キュート",brand:"メープルリボン",category:"シューズ",ap:750,n:{code:"E1-15_R",rarity:"R"},p:null},
  {k:"E1-16",series:"1",name:"チャーミーリボンアクセ",type:"キュート",brand:"メープルリボン",category:"アクセサリー",ap:450,n:{code:"E1-16_R",rarity:"R"},p:null},
  {k:"E1-17",series:"1",name:"クリアネスイエロートップス",type:"キュート",brand:"エンジェリーシュガー",category:"トップス",ap:700,n:{code:"E1-17_R",rarity:"R"},p:null},
  {k:"E1-18",series:"1",name:"クリアネスイエロースカート",type:"キュート",brand:"エンジェリーシュガー",category:"ボトムス",ap:750,n:{code:"E1-18_R",rarity:"R"},p:null},
  {k:"E1-19",series:"1",name:"クリアネスイエローパンプス",type:"キュート",brand:"エンジェリーシュガー",category:"シューズ",ap:650,n:{code:"E1-19_R",rarity:"R"},p:null},
  {k:"E1-20",series:"1",name:"クリアネスイエローアクセ",type:"キュート",brand:"エンジェリーシュガー",category:"アクセサリー",ap:450,n:{code:"E1-20_R",rarity:"R"},p:null},
  {k:"E1-21",series:"1",name:"ピンクステージベスト",type:"キュート",brand:"ノーブランド",category:"トップス",ap:500,n:{code:"E1-21_N",rarity:"N"},p:null},
  {k:"E1-22",series:"1",name:"ピンクステージスカート",type:"キュート",brand:"ノーブランド",category:"ボトムス",ap:400,n:{code:"E1-22_N",rarity:"N"},p:null},
  {k:"E1-23",series:"1",name:"ピンクステージシューズ",type:"キュート",brand:"ノーブランド",category:"シューズ",ap:350,n:{code:"E1-23_N",rarity:"N"},p:null},
  {k:"E1-24",series:"1",name:"パフスリーブレモンカラーボレロ",type:"キュート",brand:"ノーブランド",category:"トップス",ap:450,n:{code:"E1-24_N",rarity:"N"},p:null},
  {k:"E1-25",series:"1",name:"ラベンダーフリルスカート",type:"キュート",brand:"ノーブランド",category:"ボトムス",ap:450,n:{code:"E1-25_N",rarity:"N"},p:null},
  {k:"E1-26",series:"1",name:"イエロー編み上げブーツ",type:"キュート",brand:"ノーブランド",category:"シューズ",ap:350,n:{code:"E1-26_N",rarity:"N"},p:null},
  {k:"E1-27",series:"1",name:"ピンクブロッサムトップス",type:"キュート",brand:"ノーブランド",category:"トップス",ap:500,n:{code:"E1-27_N",rarity:"N"},p:null},
  {k:"E1-28",series:"1",name:"ピンクブロッサムスカート",type:"キュート",brand:"ノーブランド",category:"ボトムス",ap:400,n:{code:"E1-28_N",rarity:"N"},p:null},
  {k:"E1-29",series:"1",name:"ピンクブロッサムブーツ",type:"キュート",brand:"ノーブランド",category:"シューズ",ap:350,n:{code:"E1-29_N",rarity:"N"},p:null},
  {k:"E1-30",series:"1",name:"オデットスワン",type:"キュート",brand:"ドリーミークラウン",category:"フルコーデ",ap:3650,n:{code:"E1-30_ER",rarity:"ER"},p:{code:"E1-30_ER_p1",rarity:"ER★"}},
  {k:"E1-31",series:"1",name:"リルリボンストーリー",type:"キュート",brand:"メープルリボン",category:"フルコーデ",ap:3650,n:{code:"E1-31_ER",rarity:"ER"},p:{code:"E1-31_ER_p1",rarity:"ER★"}},
  {k:"E1-32",series:"1",name:"オーロラペガサス",type:"キュート",brand:"ノーブランド",category:"フルコーデ",ap:3650,n:{code:"E1-32_ER",rarity:"ER"},p:{code:"E1-32_ER_p1",rarity:"ER★"}},
  {k:"E1-33",series:"1",name:"天の川コズミックワンショルダー",type:"クール",brand:"フューチャリングガール",category:"トップス",ap:1100,n:{code:"E1-33_PR",rarity:"PR"},p:{code:"E1-33_PR_p1",rarity:"PR★"}},
  {k:"E1-34",series:"1",name:"天の川コズミックスカート",type:"クール",brand:"フューチャリングガール",category:"ボトムス",ap:950,n:{code:"E1-34_PR",rarity:"PR"},p:{code:"E1-34_PR_p1",rarity:"PR★"}},
  {k:"E1-35",series:"1",name:"天の川コズミックブーツ",type:"クール",brand:"フューチャリングガール",category:"シューズ",ap:1000,n:{code:"E1-35_PR",rarity:"PR"},p:{code:"E1-35_PR_p1",rarity:"PR★"}},
  {k:"E1-36",series:"1",name:"天の川コズミックカチューシャ",type:"クール",brand:"フューチャリングガール",category:"アクセサリー",ap:600,n:{code:"E1-36_PR",rarity:"PR"},p:{code:"E1-36_PR_p1",rarity:"PR★"}},
  {k:"E1-37",series:"1",name:"プリズムサイバーグラフィックワンピ",type:"クール",brand:"フューチャリングガール",category:"トップス&ボトムス",ap:1450,n:{code:"E1-37_R",rarity:"R"},p:null},
  {k:"E1-38",series:"1",name:"ブラックモダンボレロ",type:"クール",brand:"フューチャリングガール",category:"トップス",ap:700,n:{code:"E1-38_R",rarity:"R"},p:null},
  {k:"E1-39",series:"1",name:"ブラックフューチャーエナメルショートパンツ",type:"クール",brand:"フューチャリングガール",category:"ボトムス",ap:750,n:{code:"E1-39_R",rarity:"R"},p:null},
  {k:"E1-40",series:"1",name:"ブラックフューチャーブーツ",type:"クール",brand:"フューチャリングガール",category:"シューズ",ap:650,n:{code:"E1-40_R",rarity:"R"},p:null},
  {k:"E1-41",series:"1",name:"ブルーステージブラウス",type:"クール",brand:"ノーブランド",category:"トップス",ap:400,n:{code:"E1-41_N",rarity:"N"},p:null},
  {k:"E1-42",series:"1",name:"ブルーステージスカート",type:"クール",brand:"ノーブランド",category:"ボトムス",ap:500,n:{code:"E1-42_N",rarity:"N"},p:null},
  {k:"E1-43",series:"1",name:"ブルーステージブーツ",type:"クール",brand:"ノーブランド",category:"シューズ",ap:350,n:{code:"E1-43_N",rarity:"N"},p:null},
  {k:"E1-44",series:"1",name:"ブラックストライプジャケット",type:"クール",brand:"ノーブランド",category:"トップス",ap:400,n:{code:"E1-44_N",rarity:"N"},p:null},
  {k:"E1-45",series:"1",name:"ダイヤモンドチェックスカート",type:"クール",brand:"ノーブランド",category:"ボトムス",ap:450,n:{code:"E1-45_N",rarity:"N"},p:null},
  {k:"E1-46",series:"1",name:"ブルーストラップシューズ",type:"クール",brand:"ノーブランド",category:"シューズ",ap:400,n:{code:"E1-46_N",rarity:"N"},p:null},
  {k:"E1-47",series:"1",name:"ネイビーブロッサムトップス",type:"クール",brand:"ノーブランド",category:"トップス",ap:400,n:{code:"E1-47_N",rarity:"N"},p:null},
  {k:"E1-48",series:"1",name:"ネイビーブロッサムスカート",type:"クール",brand:"ノーブランド",category:"ボトムス",ap:500,n:{code:"E1-48_N",rarity:"N"},p:null},
  {k:"E1-49",series:"1",name:"ネイビーブロッサムブーツ",type:"クール",brand:"ノーブランド",category:"シューズ",ap:350,n:{code:"E1-49_N",rarity:"N"},p:null},
  {k:"E1-50",series:"1",name:"ドリームエミネンス",type:"クール",brand:"ノーブランド",category:"フルコーデ",ap:3650,n:{code:"E1-50_ER",rarity:"ER"},p:{code:"E1-50_ER_p1",rarity:"ER★"}},
  {k:"E1-51",series:"1",name:"レジェンダリールージュドレス",type:"セクシー",brand:"ノーブランド",category:"トップス&ボトムス",ap:2000,n:{code:"E1-51_PR",rarity:"PR"},p:null},
  {k:"E1-52",series:"1",name:"レジェンダリールージュパンプス",type:"セクシー",brand:"ノーブランド",category:"シューズ",ap:1050,n:{code:"E1-52_PR",rarity:"PR"},p:null},
  {k:"E1-53",series:"1",name:"アゲハレッドコクーンワンピ",type:"セクシー",brand:"スパイシーアゲハ",category:"トップス&ボトムス",ap:1450,n:{code:"E1-53_R",rarity:"R"},p:null},
  {k:"E1-54",series:"1",name:"アゲハレッドミュール",type:"セクシー",brand:"スパイシーアゲハ",category:"シューズ",ap:650,n:{code:"E1-54_R",rarity:"R"},p:null},
  {k:"E1-55",series:"1",name:"パープルジュエリーワンピ",type:"セクシー",brand:"スパイシーアゲハ",category:"トップス&ボトムス",ap:1450,n:{code:"E1-55_R",rarity:"R"},p:null},
  {k:"E1-56",series:"1",name:"ゴールドチェーングラディエーター",type:"セクシー",brand:"スパイシーアゲハ",category:"シューズ",ap:650,n:{code:"E1-56_R",rarity:"R"},p:null},
  {k:"E1-57",series:"1",name:"アゲハロゴフリルトップス",type:"セクシー",brand:"スパイシーアゲハ",category:"トップス",ap:700,n:{code:"E1-57_R",rarity:"R"},p:null},
  {k:"E1-58",series:"1",name:"アゲハファーつきスカート",type:"セクシー",brand:"スパイシーアゲハ",category:"ボトムス",ap:750,n:{code:"E1-58_R",rarity:"R"},p:null},
  {k:"E1-59",series:"1",name:"ブラックシフォンカチューシャ",type:"セクシー",brand:"ノーブランド",category:"アクセサリー",ap:450,n:{code:"E1-59_R",rarity:"R"},p:null},
  {k:"E1-60",series:"1",name:"パープルステージトップス",type:"セクシー",brand:"ノーブランド",category:"トップス",ap:500,n:{code:"E1-60_N",rarity:"N"},p:null},
  {k:"E1-61",series:"1",name:"パープルステージスカート",type:"セクシー",brand:"ノーブランド",category:"ボトムス",ap:350,n:{code:"E1-61_N",rarity:"N"},p:null},
  {k:"E1-62",series:"1",name:"パープルステージニーハイパンプス",type:"セクシー",brand:"ノーブランド",category:"シューズ",ap:400,n:{code:"E1-62_N",rarity:"N"},p:null},
  {k:"E1-63",series:"1",name:"プッチがらシャイニングトップス",type:"セクシー",brand:"ノーブランド",category:"トップス",ap:450,n:{code:"E1-63_N",rarity:"N"},p:null},
  {k:"E1-64",series:"1",name:"ブラックウォッシュデニムミニ",type:"セクシー",brand:"ノーブランド",category:"ボトムス",ap:450,n:{code:"E1-64_N",rarity:"N"},p:null},
  {k:"E1-65",series:"1",name:"セクシーロゴチューブトップ",type:"セクシー",brand:"ノーブランド",category:"トップス",ap:400,n:{code:"E1-65_N",rarity:"N"},p:null},
  {k:"E1-66",series:"1",name:"ベルトつきレザースカート",type:"セクシー",brand:"ノーブランド",category:"ボトムス",ap:450,n:{code:"E1-66_N",rarity:"N"},p:null},
  {k:"E1-67",series:"1",name:"サイハイレザーブーツ",type:"セクシー",brand:"ノーブランド",category:"シューズ",ap:400,n:{code:"E1-67_N",rarity:"N"},p:null},
  {k:"E1-68",series:"1",name:"パープルブロッサムトップス",type:"セクシー",brand:"ノーブランド",category:"トップス",ap:500,n:{code:"E1-68_N",rarity:"N"},p:null},
  {k:"E1-69",series:"1",name:"パープルブロッサムスカート",type:"セクシー",brand:"ノーブランド",category:"ボトムス",ap:350,n:{code:"E1-69_N",rarity:"N"},p:null},
  {k:"E1-70",series:"1",name:"パープルブロッサムブーツ",type:"セクシー",brand:"ノーブランド",category:"シューズ",ap:400,n:{code:"E1-70_N",rarity:"N"},p:null},
  {k:"E1-71",series:"1",name:"サンシャインスターウェイトップス",type:"ポップ",brand:"ノーブランド",category:"トップス",ap:1000,n:{code:"E1-71_PR",rarity:"PR"},p:null},
  {k:"E1-72",series:"1",name:"サンシャインスターウェイスカート",type:"ポップ",brand:"ノーブランド",category:"ボトムス",ap:1100,n:{code:"E1-72_PR",rarity:"PR"},p:null},
  {k:"E1-73",series:"1",name:"サンシャインスターウェイシューズ",type:"ポップ",brand:"ノーブランド",category:"シューズ",ap:950,n:{code:"E1-73_PR",rarity:"PR"},p:null},
  {k:"E1-74",series:"1",name:"サンシャインスターウェイカチューシャ",type:"ポップ",brand:"ノーブランド",category:"アクセサリー",ap:600,n:{code:"E1-74_PR",rarity:"PR"},p:null},
  {k:"E1-75",series:"1",name:"サンライズスターウェイトップス",type:"ポップ",brand:"ノーブランド",category:"トップス",ap:1100,n:{code:"E1-75_PR",rarity:"PR"},p:null},
  {k:"E1-76",series:"1",name:"サンライズスターウェイスカート",type:"ポップ",brand:"ノーブランド",category:"ボトムス",ap:950,n:{code:"E1-76_PR",rarity:"PR"},p:null},
  {k:"E1-77",series:"1",name:"サンライズスターウェイシューズ",type:"ポップ",brand:"ノーブランド",category:"シューズ",ap:1000,n:{code:"E1-77_PR",rarity:"PR"},p:null},
  {k:"E1-78",series:"1",name:"サンライズスターウェイカチューシャ",type:"ポップ",brand:"ノーブランド",category:"アクセサリー",ap:600,n:{code:"E1-78_PR",rarity:"PR"},p:null},
  {k:"E1-79",series:"1",name:"サンセットスターウェイトップス",type:"ポップ",brand:"ノーブランド",category:"トップス",ap:950,n:{code:"E1-79_PR",rarity:"PR"},p:null},
  {k:"E1-80",series:"1",name:"サンセットスターウェイスカート",type:"ポップ",brand:"ノーブランド",category:"ボトムス",ap:1000,n:{code:"E1-80_PR",rarity:"PR"},p:null},
  {k:"E1-81",series:"1",name:"サンセットスターウェイシューズ",type:"ポップ",brand:"ノーブランド",category:"シューズ",ap:1100,n:{code:"E1-81_PR",rarity:"PR"},p:null},
  {k:"E1-82",series:"1",name:"サンセットスターウェイカチューシャ",type:"ポップ",brand:"ノーブランド",category:"アクセサリー",ap:600,n:{code:"E1-82_PR",rarity:"PR"},p:null},
  {k:"E1-83",series:"1",name:"イエローブロッサムトップス",type:"ポップ",brand:"ノーブランド",category:"トップス",ap:400,n:{code:"E1-83_N",rarity:"N"},p:null},
  {k:"E1-84",series:"1",name:"イエローブロッサムスカート",type:"ポップ",brand:"ノーブランド",category:"ボトムス",ap:350,n:{code:"E1-84_N",rarity:"N"},p:null},
  {k:"E1-85",series:"1",name:"イエローブロッサムブーツ",type:"ポップ",brand:"ノーブランド",category:"シューズ",ap:500,n:{code:"E1-85_N",rarity:"N"},p:null},
  {k:"E2-01",series:"2",name:"たまごっちスカイトップス",type:"キュート",brand:"ノーブランド",category:"トップス",ap:1000,n:{code:"E2-01_PR",rarity:"PR"},p:null},
  {k:"E2-02",series:"2",name:"たまごっちスカイスカート",type:"キュート",brand:"ノーブランド",category:"ボトムス",ap:1050,n:{code:"E2-02_PR",rarity:"PR"},p:null},
  {k:"E2-03",series:"2",name:"たまごっちスカイサンダル",type:"キュート",brand:"ノーブランド",category:"シューズ",ap:1000,n:{code:"E2-03_PR",rarity:"PR"},p:null},
  {k:"E2-04",series:"2",name:"スイートレストランシャツ",type:"キュート",brand:"エンジェリーシュガー",category:"トップス",ap:700,n:{code:"E2-04_R",rarity:"R"},p:null},
  {k:"E2-05",series:"2",name:"スイートレストランスカート",type:"キュート",brand:"エンジェリーシュガー",category:"ボトムス",ap:650,n:{code:"E2-05_R",rarity:"R"},p:null},
  {k:"E2-06",series:"2",name:"スイートレストランシューズ",type:"キュート",brand:"エンジェリーシュガー",category:"シューズ",ap:750,n:{code:"E2-06_R",rarity:"R"},p:null},
  {k:"E2-07",series:"2",name:"スイートレストランリボン",type:"キュート",brand:"ノーブランド",category:"アクセサリー",ap:450,n:{code:"E2-07_R",rarity:"R"},p:null},
  {k:"E2-08",series:"2",name:"エンジェリースタートップス",type:"キュート",brand:"エンジェリーシュガー",category:"トップス",ap:650,n:{code:"E2-08_R",rarity:"R"},p:null},
  {k:"E2-09",series:"2",name:"エンジェリースタースカート",type:"キュート",brand:"エンジェリーシュガー",category:"ボトムス",ap:700,n:{code:"E2-09_R",rarity:"R"},p:null},
  {k:"E2-10",series:"2",name:"エンジェリースターパンプス",type:"キュート",brand:"エンジェリーシュガー",category:"シューズ",ap:750,n:{code:"E2-10_R",rarity:"R"},p:null},
  {k:"E2-11",series:"2",name:"レジェンダリーチェックセットアップ",type:"キュート",brand:"ノーブランド",category:"トップス&ボトムス",ap:1350,n:{code:"E2-11_R",rarity:"R"},p:null},
  {k:"E2-12",series:"2",name:"レジェンダリーチェックローファー",type:"キュート",brand:"ノーブランド",category:"シューズ",ap:750,n:{code:"E2-12_R",rarity:"R"},p:null},
  {k:"E2-13",series:"2",name:"ラベンダーティアードワンピース",type:"キュート",brand:"ノーブランド",category:"トップス&ボトムス",ap:850,n:{code:"E2-13_N",rarity:"N"},p:null},
  {k:"E2-14",series:"2",name:"ラベンダーリボンウエッジソール",type:"キュート",brand:"ノーブランド",category:"シューズ",ap:400,n:{code:"E2-14_N",rarity:"N"},p:null},
  {k:"E2-15",series:"2",name:"ピンクパレードベスト",type:"キュート",brand:"ノーブランド",category:"トップス",ap:450,n:{code:"E2-15_N",rarity:"N"},p:null},
  {k:"E2-16",series:"2",name:"ピンクパレードスカート",type:"キュート",brand:"ノーブランド",category:"ボトムス",ap:400,n:{code:"E2-16_N",rarity:"N"},p:null},
  {k:"E2-17",series:"2",name:"ピンクパレードショートブーツ",type:"キュート",brand:"ノーブランド",category:"シューズ",ap:400,n:{code:"E2-17_N",rarity:"N"},p:null},
  {k:"E2-18",series:"2",name:"エンジェルアリス",type:"キュート",brand:"エンジェリーシュガー",category:"フルコーデ",ap:3650,n:{code:"E2-18_ER",rarity:"ER"},p:{code:"E2-18_ER_p1",rarity:"ER★"}},
  {k:"E2-19",series:"2",name:"たまごっちウォーターワンピース",type:"クール",brand:"ノーブランド",category:"トップス&ボトムス",ap:2050,n:{code:"E2-19_PR",rarity:"PR"},p:null},
  {k:"E2-20",series:"2",name:"たまごっちウォーターパンプス",type:"クール",brand:"ノーブランド",category:"シューズ",ap:1000,n:{code:"E2-20_PR",rarity:"PR"},p:null},
  {k:"E2-21",series:"2",name:"パイロットガールジャケット",type:"クール",brand:"フューチャリングガール",category:"トップス",ap:650,n:{code:"E2-21_R",rarity:"R"},p:null},
  {k:"E2-22",series:"2",name:"パイロットガールスカート",type:"クール",brand:"フューチャリングガール",category:"ボトムス",ap:800,n:{code:"E2-22_R",rarity:"R"},p:null},
  {k:"E2-23",series:"2",name:"パイロットガールブーツ",type:"クール",brand:"フューチャリングガール",category:"シューズ",ap:650,n:{code:"E2-23_R",rarity:"R"},p:null},
  {k:"E2-24",series:"2",name:"パイロットガールアクセサリー",type:"クール",brand:"ノーブランド",category:"アクセサリー",ap:450,n:{code:"E2-24_R",rarity:"R"},p:null},
  {k:"E2-25",series:"2",name:"ゴシックスタートップス",type:"クール",brand:"ロリゴシック",category:"トップス",ap:750,n:{code:"E2-25_R",rarity:"R"},p:null},
  {k:"E2-26",series:"2",name:"ゴシックスターフリルスカート",type:"クール",brand:"ロリゴシック",category:"ボトムス",ap:700,n:{code:"E2-26_R",rarity:"R"},p:null},
  {k:"E2-27",series:"2",name:"ゴシックスターシューズ",type:"クール",brand:"ロリゴシック",category:"シューズ",ap:650,n:{code:"E2-27_R",rarity:"R"},p:null},
  {k:"E2-28",series:"2",name:"ダンススタートップス",type:"クール",brand:"ダンスフュージョン",category:"トップス",ap:650,n:{code:"E2-28_R",rarity:"R"},p:null},
  {k:"E2-29",series:"2",name:"ダンススターショーパン",type:"クール",brand:"ダンスフュージョン",category:"ボトムス",ap:750,n:{code:"E2-29_R",rarity:"R"},p:null},
  {k:"E2-30",series:"2",name:"ダンススターブーツ",type:"クール",brand:"ダンスフュージョン",category:"シューズ",ap:700,n:{code:"E2-30_R",rarity:"R"},p:null},
  {k:"E2-31",series:"2",name:"ホワイトサイバーノースリーブ",type:"クール",brand:"ノーブランド",category:"トップス",ap:450,n:{code:"E2-31_N",rarity:"N"},p:null},
  {k:"E2-32",series:"2",name:"サイバーホットミニ",type:"クール",brand:"ノーブランド",category:"ボトムス",ap:350,n:{code:"E2-32_N",rarity:"N"},p:null},
  {k:"E2-33",series:"2",name:"クロスベルトブーツ",type:"クール",brand:"ノーブランド",category:"シューズ",ap:450,n:{code:"E2-33_N",rarity:"N"},p:null},
  {k:"E2-34",series:"2",name:"テクノ風ジャージ",type:"クール",brand:"ノーブランド",category:"トップス",ap:450,n:{code:"E2-34_N",rarity:"N"},p:null},
  {k:"E2-35",series:"2",name:"サイバープリーツスカート",type:"クール",brand:"ノーブランド",category:"ボトムス",ap:350,n:{code:"E2-35_N",rarity:"N"},p:null},
  {k:"E2-36",series:"2",name:"サイバーラバーブーツ",type:"クール",brand:"ノーブランド",category:"シューズ",ap:450,n:{code:"E2-36_N",rarity:"N"},p:null},
  {k:"E2-37",series:"2",name:"ブルーパレードトップス",type:"クール",brand:"ノーブランド",category:"トップス",ap:400,n:{code:"E2-37_N",rarity:"N"},p:null},
  {k:"E2-38",series:"2",name:"ブルーパレードスカート",type:"クール",brand:"ノーブランド",category:"ボトムス",ap:450,n:{code:"E2-38_N",rarity:"N"},p:null},
  {k:"E2-39",series:"2",name:"ブルーパレードブーツ",type:"クール",brand:"ノーブランド",category:"シューズ",ap:400,n:{code:"E2-39_N",rarity:"N"},p:null},
  {k:"E2-40",series:"2",name:"スノープリンセス",type:"クール",brand:"ロリゴシック",category:"フルコーデ",ap:3650,n:{code:"E2-40_ER",rarity:"ER"},p:{code:"E2-40_ER_p1",rarity:"ER★"}},
  {k:"E2-41",series:"2",name:"ソウルマリオネット",type:"クール",brand:"ダンスフュージョン",category:"フルコーデ",ap:3650,n:{code:"E2-41_ER",rarity:"ER"},p:{code:"E2-41_ER_p1",rarity:"ER★"}},
  {k:"E2-42",series:"2",name:"ローズボンボントップス",type:"セクシー",brand:"スパイシーアゲハ",category:"トップス",ap:1000,n:{code:"E2-42_PR",rarity:"PR"},p:{code:"E2-42_PR_p1",rarity:"PR★"}},
  {k:"E2-43",series:"2",name:"ローズボンボンスカート",type:"セクシー",brand:"スパイシーアゲハ",category:"ボトムス",ap:1100,n:{code:"E2-43_PR",rarity:"PR"},p:{code:"E2-43_PR_p1",rarity:"PR★"}},
  {k:"E2-44",series:"2",name:"ローズボンボンブーツ",type:"セクシー",brand:"スパイシーアゲハ",category:"シューズ",ap:950,n:{code:"E2-44_PR",rarity:"PR"},p:{code:"E2-44_PR_p1",rarity:"PR★"}},
  {k:"E2-45",series:"2",name:"ローズボンボンヘアコサージュ",type:"セクシー",brand:"スパイシーアゲハ",category:"アクセサリー",ap:600,n:{code:"E2-45_PR",rarity:"PR"},p:{code:"E2-45_PR_p1",rarity:"PR★"}},
  {k:"E2-46",series:"2",name:"たまごっちプラネッツワンショルダー",type:"セクシー",brand:"ノーブランド",category:"トップス",ap:1050,n:{code:"E2-46_PR",rarity:"PR"},p:null},
  {k:"E2-47",series:"2",name:"たまごっちプラネッツスカート",type:"セクシー",brand:"ノーブランド",category:"ボトムス",ap:1000,n:{code:"E2-47_PR",rarity:"PR"},p:null},
  {k:"E2-48",series:"2",name:"たまごっちプラネッツサンダル",type:"セクシー",brand:"ノーブランド",category:"シューズ",ap:1000,n:{code:"E2-48_PR",rarity:"PR"},p:null},
  {k:"E2-49",series:"2",name:"グリッターバイオレットコルセット",type:"セクシー",brand:"スパイシーアゲハ",category:"トップス",ap:700,n:{code:"E2-49_R",rarity:"R"},p:null},
  {k:"E2-50",series:"2",name:"グリッターバイオレットスカート",type:"セクシー",brand:"スパイシーアゲハ",category:"ボトムス",ap:700,n:{code:"E2-50_R",rarity:"R"},p:null},
  {k:"E2-51",series:"2",name:"グリッターバイオレットサンダル",type:"セクシー",brand:"スパイシーアゲハ",category:"シューズ",ap:700,n:{code:"E2-51_R",rarity:"R"},p:null},
  {k:"E2-52",series:"2",name:"サングリアスタートップス",type:"セクシー",brand:"サングリアロッサ",category:"トップス",ap:650,n:{code:"E2-52_R",rarity:"R"},p:null},
  {k:"E2-53",series:"2",name:"サングリアスタースカート",type:"セクシー",brand:"サングリアロッサ",category:"ボトムス",ap:750,n:{code:"E2-53_R",rarity:"R"},p:null},
  {k:"E2-54",series:"2",name:"サングリアスターブーツ",type:"セクシー",brand:"サングリアロッサ",category:"シューズ",ap:700,n:{code:"E2-54_R",rarity:"R"},p:null},
  {k:"E2-55",series:"2",name:"ルージュベアトップ",type:"セクシー",brand:"ノーブランド",category:"トップス",ap:350,n:{code:"E2-55_N",rarity:"N"},p:null},
  {k:"E2-56",series:"2",name:"ボルドーひらミニスカート",type:"セクシー",brand:"ノーブランド",category:"ボトムス",ap:450,n:{code:"E2-56_N",rarity:"N"},p:null},
  {k:"E2-57",series:"2",name:"スタッズつきブーティー",type:"セクシー",brand:"ノーブランド",category:"シューズ",ap:450,n:{code:"E2-57_N",rarity:"N"},p:null},
  {k:"E2-58",series:"2",name:"ジングルベルのラブリーサンタスカート",type:"セクシー",brand:"ノーブランド",category:"トップス&ボトムス",ap:900,n:{code:"E2-58_N",rarity:"N"},p:null},
  {k:"E2-59",series:"2",name:"ジングルベルのラブリーサンタブーツ",type:"セクシー",brand:"ノーブランド",category:"シューズ",ap:350,n:{code:"E2-59_N",rarity:"N"},p:null},
  {k:"E2-60",series:"2",name:"ジングルベルのラブリーサンタ帽",type:"セクシー",brand:"ノーブランド",category:"アクセサリー",ap:350,n:{code:"E2-60_N",rarity:"N"},p:null},
  {k:"E2-61",series:"2",name:"パッションパレードトップス",type:"セクシー",brand:"ノーブランド",category:"トップス",ap:400,n:{code:"E2-61_N",rarity:"N"},p:null},
  {k:"E2-62",series:"2",name:"パッションパレードスカート",type:"セクシー",brand:"ノーブランド",category:"ボトムス",ap:400,n:{code:"E2-62_N",rarity:"N"},p:null},
  {k:"E2-63",series:"2",name:"パッションパレードニーハイブーツ",type:"セクシー",brand:"ノーブランド",category:"シューズ",ap:450,n:{code:"E2-63_N",rarity:"N"},p:null},
  {k:"E2-64",series:"2",name:"ローズガラスプリンセス",type:"セクシー",brand:"サングリアロッサ",category:"フルコーデ",ap:3650,n:{code:"E2-64_ER",rarity:"ER"},p:{code:"E2-64_ER_p1",rarity:"ER★"}},
  {k:"E2-65",series:"2",name:"羽衣プリンセス",type:"セクシー",brand:"桜色花伝",category:"フルコーデ",ap:3650,n:{code:"E2-65_ER",rarity:"ER"},p:{code:"E2-65_ER_p1",rarity:"ER★"}},
  {k:"E2-66",series:"2",name:"トロピカルバスケットワンショルダー",type:"ポップ",brand:"ハッピーレインボー",category:"トップス",ap:1100,n:{code:"E2-66_PR",rarity:"PR"},p:{code:"E2-66_PR_p1",rarity:"PR★"}},
  {k:"E2-67",series:"2",name:"トロピカルバスケットスカート",type:"ポップ",brand:"ハッピーレインボー",category:"ボトムス",ap:1000,n:{code:"E2-67_PR",rarity:"PR"},p:{code:"E2-67_PR_p1",rarity:"PR★"}},
  {k:"E2-68",series:"2",name:"トロピカルバスケットシューズ",type:"ポップ",brand:"ハッピーレインボー",category:"シューズ",ap:950,n:{code:"E2-68_PR",rarity:"PR"},p:{code:"E2-68_PR_p1",rarity:"PR★"}},
  {k:"E2-69",series:"2",name:"トロピカルバスケットカチューシャ",type:"ポップ",brand:"ハッピーレインボー",category:"アクセサリー",ap:600,n:{code:"E2-69_PR",rarity:"PR"},p:{code:"E2-69_PR_p1",rarity:"PR★"}},
  {k:"E2-70",series:"2",name:"たまごっちランドワンピース",type:"ポップ",brand:"ノーブランド",category:"トップス&ボトムス",ap:2050,n:{code:"E2-70_PR",rarity:"PR"},p:null},
  {k:"E2-71",series:"2",name:"たまごっちランドブーツ",type:"ポップ",brand:"ノーブランド",category:"シューズ",ap:1000,n:{code:"E2-71_PR",rarity:"PR"},p:null},
  {k:"E2-72",series:"2",name:"たまごっちパラダイスカチューシャ",type:"ポップ",brand:"ノーブランド",category:"アクセサリー",ap:600,n:{code:"E2-72_PR",rarity:"PR"},p:null},
  {k:"E2-73",series:"2",name:"ハッピーファンキーベスト",type:"ポップ",brand:"ハッピーレインボー",category:"トップス",ap:700,n:{code:"E2-73_R",rarity:"R"},p:null},
  {k:"E2-74",series:"2",name:"ハッピーファンキースカート",type:"ポップ",brand:"ハッピーレインボー",category:"ボトムス",ap:700,n:{code:"E2-74_R",rarity:"R"},p:null},
  {k:"E2-75",series:"2",name:"ハッピーファンキーブーツ",type:"ポップ",brand:"ハッピーレインボー",category:"シューズ",ap:700,n:{code:"E2-75_R",rarity:"R"},p:null},
  {k:"E2-76",series:"2",name:"ヴィヴィッドスタートップス",type:"ポップ",brand:"ヴィヴィッドキス",category:"トップス",ap:750,n:{code:"E2-76_R",rarity:"R"},p:null},
  {k:"E2-77",series:"2",name:"ヴィヴィッドスタースカート",type:"ポップ",brand:"ヴィヴィッドキス",category:"ボトムス",ap:650,n:{code:"E2-77_R",rarity:"R"},p:null},
  {k:"E2-78",series:"2",name:"ヴィヴィッドスターサンダル",type:"ポップ",brand:"ヴィヴィッドキス",category:"シューズ",ap:700,n:{code:"E2-78_R",rarity:"R"},p:null},
  {k:"E2-79",series:"2",name:"イエローステージボレロ",type:"ポップ",brand:"ノーブランド",category:"トップス",ap:450,n:{code:"E2-79_N",rarity:"N"},p:null},
  {k:"E2-80",series:"2",name:"イエローステージスカート",type:"ポップ",brand:"ノーブランド",category:"ボトムス",ap:350,n:{code:"E2-80_N",rarity:"N"},p:null},
  {k:"E2-81",series:"2",name:"イエローステージパンプス",type:"ポップ",brand:"ノーブランド",category:"シューズ",ap:450,n:{code:"E2-81_N",rarity:"N"},p:null},
  {k:"E2-82",series:"2",name:"イエローパレードショートベスト",type:"ポップ",brand:"ノーブランド",category:"トップス",ap:400,n:{code:"E2-82_N",rarity:"N"},p:null},
  {k:"E2-83",series:"2",name:"イエローパレードスカート",type:"ポップ",brand:"ノーブランド",category:"ボトムス",ap:450,n:{code:"E2-83_N",rarity:"N"},p:null},
  {k:"E2-84",series:"2",name:"イエローパレードスニーカー",type:"ポップ",brand:"ノーブランド",category:"シューズ",ap:400,n:{code:"E2-84_N",rarity:"N"},p:null},
  {k:"E2-85",series:"2",name:"クララキャロル",type:"ポップ",brand:"ヴィヴィッドキス",category:"フルコーデ",ap:3650,n:{code:"E2-85_ER",rarity:"ER"},p:{code:"E2-85_ER_p1",rarity:"ER★"}},
  {k:"EP-001",series:"promo",name:"ピンクステージベスト＆スカート",type:"キュート",brand:"ノーブランド",category:"トップス&ボトムス",ap:900,n:{code:"EP-001_N",rarity:"N"},p:null},
  {k:"EP-002",series:"promo",name:"レジェンダリールージュティアラ",type:"セクシー",brand:"ノーブランド",category:"アクセサリー",ap:600,n:{code:"EP-002_PR",rarity:"PR"},p:null},
  {k:"EP-003",series:"promo",name:"エメラルドコクーンワンピ",type:"セクシー",brand:"スパイシーアゲハ",category:"トップス&ボトムス",ap:900,n:{code:"EP-003_N",rarity:"N"},p:null},
  {k:"EP-004",series:"promo",name:"エメラルドアゲハミュール",type:"セクシー",brand:"スパイシーアゲハ",category:"シューズ",ap:350,n:{code:"EP-004_N",rarity:"N"},p:null},
  {k:"EP-005",series:"promo",name:"ピンクシフォンカチューシャ",type:"セクシー",brand:"ノーブランド",category:"アクセサリー",ap:350,n:{code:"EP-005_N",rarity:"N"},p:null},
  {k:"EP-006",series:"promo",name:"ピンクリボンつきフリルシャツ",type:"キュート",brand:"ノーブランド",category:"トップス",ap:400,n:{code:"EP-006_N",rarity:"N"},p:null},
  {k:"EP-007",series:"promo",name:"ピンクアーガイルカーデ",type:"キュート",brand:"エンジェリーシュガー",category:"トップス",ap:400,n:{code:"EP-007_N",rarity:"N"},p:null},
  {k:"EP-008",series:"promo",name:"ピンクプリーツスカート",type:"キュート",brand:"エンジェリーシュガー",category:"ボトムス",ap:500,n:{code:"EP-008_N",rarity:"N"},p:null},
  {k:"EP-009",series:"promo",name:"ガーリーローファー",type:"キュート",brand:"エンジェリーシュガー",category:"シューズ",ap:350,n:{code:"EP-009_N",rarity:"N"},p:null},
  {k:"EP-010",series:"promo",name:"ピンクリボンカチューシャ",type:"キュート",brand:"ノーブランド",category:"アクセサリー",ap:350,n:{code:"EP-010_N",rarity:"N"},p:null},
  {k:"EP-011",series:"promo",name:"スターライト学園ピンクジャージ",type:"キュート",brand:"ノーブランド",category:"トップス&ボトムス",ap:850,n:{code:"EP-011_N",rarity:"N"},p:null},
  {k:"EP-012",series:"promo",name:"スターライト学園ブルージャージ",type:"クール",brand:"ノーブランド",category:"トップス&ボトムス",ap:850,n:{code:"EP-012_N",rarity:"N"},p:null},
  {k:"EP-013",series:"promo",name:"スターライト学園パープルジャージ",type:"セクシー",brand:"ノーブランド",category:"トップス&ボトムス",ap:850,n:{code:"EP-013_N",rarity:"N"},p:null},
  {k:"EP-014",series:"promo",name:"スターライト学園オレンジジャージ",type:"ポップ",brand:"ノーブランド",category:"トップス&ボトムス",ap:850,n:{code:"EP-014_N",rarity:"N"},p:null},
  {k:"EP-015",series:"promo",name:"スターライト学園スニーカー",type:"キュート",brand:"ノーブランド",category:"シューズ",ap:400,n:{code:"EP-015_N",rarity:"N"},p:null},
  {k:"EP-016",series:"promo",name:"ブラックダイヤモンドジュエリーワンピ",type:"セクシー",brand:"ノーブランド",category:"トップス&ボトムス",ap:850,n:{code:"EP-016_N",rarity:"N"},p:null},
  {k:"EP-017",series:"promo",name:"ピンクの小花柄ワンピ",type:"キュート",brand:"エンジェリーシュガー",category:"トップス&ボトムス",ap:900,n:{code:"EP-017_N",rarity:"N"},p:null},
  {k:"EP-018",series:"promo",name:"編み上げラベンダーブーツ",type:"キュート",brand:"エンジェリーシュガー",category:"シューズ",ap:350,n:{code:"EP-018_N",rarity:"N"},p:null},
  {k:"EP-019",series:"promo",name:"エンジェリーベアフリルトップス",type:"キュート",brand:"エンジェリーシュガー",category:"トップス",ap:400,n:{code:"EP-019_N",rarity:"N"},p:null},
  {k:"EP-020",series:"promo",name:"エンジェリーベアパステルスカート",type:"キュート",brand:"エンジェリーシュガー",category:"ボトムス",ap:450,n:{code:"EP-020_N",rarity:"N"},p:null},
  {k:"EP-021",series:"promo",name:"エンジェリーベアスニーカー",type:"キュート",brand:"エンジェリーシュガー",category:"シューズ",ap:400,n:{code:"EP-021_N",rarity:"N"},p:null},
  {k:"EP-022",series:"promo",name:"エンジェリーベアリボン",type:"キュート",brand:"エンジェリーシュガー",category:"アクセサリー",ap:350,n:{code:"EP-022_N",rarity:"N"},p:null},
  {k:"EP-023",series:"promo",name:"ミントシフォントップス",type:"キュート",brand:"ノーブランド",category:"トップス",ap:350,n:{code:"EP-023_N",rarity:"N"},p:null},
  {k:"EP-024",series:"promo",name:"花柄ショートパンツ",type:"キュート",brand:"ノーブランド",category:"ボトムス",ap:400,n:{code:"EP-024_N",rarity:"N"},p:null},
  {k:"EP-025",series:"promo",name:"折り返しピンクショートブーツ",type:"キュート",brand:"ノーブランド",category:"シューズ",ap:450,n:{code:"EP-025_N",rarity:"N"},p:null},
  {k:"EP-026",series:"promo",name:"レインボープリントシャツ",type:"クール",brand:"ノーブランド",category:"トップス",ap:400,n:{code:"EP-026_N",rarity:"N"},p:null},
  {k:"EP-027",series:"promo",name:"ブラックスキニーパンツ",type:"クール",brand:"ノーブランド",category:"ボトムス",ap:400,n:{code:"EP-027_N",rarity:"N"},p:null},
  {k:"EP-028",series:"promo",name:"ブルーニーハイブーツ",type:"クール",brand:"ノーブランド",category:"シューズ",ap:400,n:{code:"EP-028_N",rarity:"N"},p:null},
  {k:"EP-029",series:"promo",name:"スターライト学園制服",type:"キュート",brand:"ノーブランド",category:"トップス&ボトムス",ap:1450,n:{code:"EP-029_R",rarity:"R"},p:null},
  {k:"EP-030",series:"promo",name:"スターライト学園ブーツ",type:"キュート",brand:"ノーブランド",category:"シューズ",ap:650,n:{code:"EP-030_R",rarity:"R"},p:null},
  {k:"EP-031",series:"promo",name:"ガーリーデビルトップス",type:"キュート",brand:"エンジェリーシュガー",category:"トップス",ap:800,n:{code:"EP-031_R",rarity:"R"},p:null},
  {k:"EP-032",series:"promo",name:"ガーリーデビルスカート",type:"キュート",brand:"エンジェリーシュガー",category:"ボトムス",ap:650,n:{code:"EP-032_R",rarity:"R"},p:null},
  {k:"EP-033",series:"promo",name:"ガーリーデビルパンプス",type:"キュート",brand:"エンジェリーシュガー",category:"シューズ",ap:650,n:{code:"EP-033_R",rarity:"R"},p:null},
  {k:"EP-034",series:"promo",name:"モンスターキャットトップス",type:"キュート",brand:"ドリーミークラウン",category:"トップス",ap:650,n:{code:"EP-034_R",rarity:"R"},p:null},
  {k:"EP-035",series:"promo",name:"モンスターキャットスカート",type:"キュート",brand:"ドリーミークラウン",category:"ボトムス",ap:650,n:{code:"EP-035_R",rarity:"R"},p:null},
  {k:"EP-036",series:"promo",name:"モンスターキャットファーブーツ",type:"キュート",brand:"ドリーミークラウン",category:"シューズ",ap:800,n:{code:"EP-036_R",rarity:"R"},p:null},
  {k:"EP-037",series:"promo",name:"エンブレムつきセーラーマリントップス＆スカート",type:"キュート",brand:"ノーブランド",category:"トップス&ボトムス",ap:850,n:{code:"EP-037_N",rarity:"N"},p:null},
  {k:"EP-038",series:"promo",name:"ブルーワークブーツ",type:"キュート",brand:"ノーブランド",category:"シューズ",ap:400,n:{code:"EP-038_N",rarity:"N"},p:null},
  {k:"EP-039",series:"promo",name:"ホワイトサンタパーカー＆スカート",type:"キュート",brand:"ドリーミークラウン",category:"トップス&ボトムス",ap:1400,n:{code:"EP-039_R",rarity:"R"},p:null},
  {k:"EP-040",series:"promo",name:"ホワイトサンタショートブーツ",type:"キュート",brand:"ドリーミークラウン",category:"シューズ",ap:700,n:{code:"EP-040_R",rarity:"R"},p:null},
  {k:"EP-041",series:"promo",name:"レジェンダリーチェックリボン",type:"キュート",brand:"ノーブランド",category:"アクセサリー",ap:450,n:{code:"EP-041_R",rarity:"R"},p:null},
  {k:"EP-042",series:"promo",name:"たまごっちパラダイスカチューシャ",type:"ポップ",brand:"ノーブランド",category:"アクセサリー",ap:600,n:{code:"EP-042_PR",rarity:"PR"},p:null},
  {k:"EP-050",series:"promo",name:"ジョイフルクリスマスドレス",type:"セクシー",brand:"ノーブランド",category:"トップス&ボトムス",ap:850,n:{code:"EP-050_N",rarity:"N"},p:null},
  {k:"EP-051",series:"promo",name:"ジョイフルクリスマスブーツ",type:"セクシー",brand:"ノーブランド",category:"シューズ",ap:400,n:{code:"EP-051_N",rarity:"N"},p:null},
  {k:"EP-052",series:"promo",name:"ジョイフルクリスマスヘアコサージュ",type:"セクシー",brand:"ノーブランド",category:"アクセサリー",ap:350,n:{code:"EP-052_N",rarity:"N"},p:null},
  {k:"EP-076",series:"promo",name:"ピンクパレードベスト&スカート",type:"キュート",brand:"ノーブランド",category:"トップス&ボトムス",ap:850,n:{code:"EP-076_N",rarity:"N"},p:null},
  ];

  var BY_KEY = new Map();
  var BY_CODE = new Map();
  CARDS.forEach(function (c, i) {
    c.order = i;
    BY_KEY.set(c.k, c);
    if (c.n) BY_CODE.set(c.n.code, { card: c, variant: 0, code: c.n.code, rarity: c.n.rarity });
    if (c.p) BY_CODE.set(c.p.code, { card: c, variant: 1, code: c.p.code, rarity: c.p.rarity });
    c.codes = [c.n ? c.n.code : null, c.p ? c.p.code : null];
  });

  function imgUrl(code) { return IMG_BASE + code + '.webp'; }
  function keyOf(code) {
    var hit = BY_CODE.get(code);
    return hit ? hit.card.k : null;
  }
  function seriesLabel(key) {
    var hit = SERIES.filter(function (s) { return s.key === key; })[0];
    return hit ? hit.label : key;
  }

  /* 保存形式: { "E1-01": [通常の枚数, パラレルの枚数], ... } */
  var MAX = 999;
  function emptyCounts() { return Object.create(null); }

  function toInt(v) {
    return typeof v === 'number' && isFinite(v) && Math.floor(v) === v ? v : null;
  }

  /* 外部から来たデータを、公式に存在するコーデだけ・0〜999の整数だけに絞る */
  function sanitize(src) {
    var out = emptyCounts();
    var info = { dropped: 0, unknown: 0, over: 0, noParallel: 0 };
    if (!src || typeof src !== 'object' || Array.isArray(src)) return { counts: out, info: info };
    var keys = Object.keys(src);
    if (keys.length > 5000) info.dropped += keys.length - 5000;
    keys.slice(0, 5000).forEach(function (k) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') { info.dropped++; return; }
      var card = BY_KEY.get(k);
      if (!card) { info.unknown++; return; }
      var v = src[k];
      var n = 0, p = 0;
      if (Array.isArray(v)) {
        n = toInt(v[0]); p = toInt(v[1]);
      } else if (typeof v === 'number') {
        n = toInt(v); p = 0;
      } else if (v && typeof v === 'object') {
        n = toInt(v.normal); p = toInt(v.parallel);
      } else { info.dropped++; return; }
      n = n == null ? 0 : Math.min(Math.max(n, 0), MAX);
      p = p == null ? 0 : Math.min(Math.max(p, 0), MAX);
      if (!card.n) n = 0;
      if (!card.p) { if (p > 0) info.noParallel++; p = 0; }
      if (n || p) out[k] = [n, p];
    });
    return { counts: out, info: info };
  }

  function qtyOf(counts, k) {
    var v = counts[k];
    return Array.isArray(v) ? v : [0, 0];
  }
  function copiesOf(counts, k) {
    var v = qtyOf(counts, k);
    return v[0] + v[1];
  }

  /* 集計。scope にシリーズkeyを渡すとそのシリーズだけ */
  function stats(counts, scope) {
    var s = {
      total: 0, owned: 0, copies: 0, dupes: 0,
      normal: { total: 0, owned: 0 }, parallel: { total: 0, owned: 0 },
      bySeries: {}, byRarity: {}, byType: {}, byBrand: {}, byCategory: {}
    };
    SERIES.forEach(function (m) { s.bySeries[m.key] = { total: 0, owned: 0, copies: 0 }; });
    CARDS.forEach(function (c) {
      if (scope && scope !== 'all' && c.series !== scope) return;
      var v = qtyOf(counts, c.k);
      [0, 1].forEach(function (i) {
        if (i === 0 && !c.n) return;
        if (i === 1 && !c.p) return;
        var n = v[i];
        var novelty = i === 0 ? c.n.rarity : c.p.rarity;
        s.total++;
        if (n > 0) s.owned++;
        s.copies += n;
        if (n > 1) s.dupes += n - 1;
        var bucket = i === 0 ? s.normal : s.parallel;
        bucket.total++;
        if (n > 0) bucket.owned++;
        var ser = s.bySeries[c.series];
        if (ser) { ser.total++; if (n > 0) ser.owned++; ser.copies += n; }
        var r = s.byRarity[novelty] || (s.byRarity[novelty] = { total: 0, owned: 0 });
        r.total++; if (n > 0) r.owned++;
        var t = s.byType[c.type] || (s.byType[c.type] = { total: 0, owned: 0 });
        t.total++; if (n > 0) t.owned++;
        var b = s.byBrand[c.brand] || (s.byBrand[c.brand] = { total: 0, owned: 0 });
        b.total++; if (n > 0) b.owned++;
        var cat = s.byCategory[c.category] || (s.byCategory[c.category] = { total: 0, owned: 0 });
        cat.total++; if (n > 0) cat.owned++;
      });
    });
    s.pct = s.total ? Math.round((s.owned / s.total) * 100) : 0;
    return s;
  }

  /* 名前からコーデをまとめる（共通の頭文字4文字以上でグループ化） */
  function coordinateGroups() {
    var sorted = CARDS.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ja'); });
    var groups = [];
    var current = null;
    sorted.forEach(function (c) {
      if (current) {
        var pre = 0;
        while (pre < current.prefix.length && pre < c.name.length && current.prefix[pre] === c.name[pre]) pre++;
        if (pre >= 4) {
          current.cards.push(c);
          current.prefix = current.prefix.slice(0, pre);
          return;
        }
      }
      current = { prefix: c.name, cards: [c] };
      groups.push(current);
    });
    return groups.filter(function (g) { return g.cards.length >= 2; }).filter(function (g) {
      /* 2文字以下の共通部分しかないものは除外 */
      return g.prefix.length >= 4;
    }).map(function (g) {
      return { name: g.prefix.replace(/[＆&・\s]+$/, ''), cards: g.cards };
    }).sort(function (a, b) { return b.cards.length - a.cards.length; });
  }

  window.OSHIKATSU = {
    cards: CARDS,
    series: SERIES,
    rarityRank: RARITY_RANK,
    typeClass: TYPE_CLASS,
    imgUrl: imgUrl,
    byKey: BY_KEY,
    byCode: BY_CODE,
    keyOf: keyOf,
    seriesLabel: seriesLabel,
    MAX: MAX,
    emptyCounts: emptyCounts,
    sanitize: sanitize,
    qtyOf: qtyOf,
    copiesOf: copiesOf,
    stats: stats,
    coordinateGroups: coordinateGroups
  };
})();
