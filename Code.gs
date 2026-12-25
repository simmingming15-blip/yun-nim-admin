/**
 * 윤님 운영자 모드 - 구글 시트 저장소 (Google Apps Script)
 *
 * 처음 한 번: 편집기에서 setup 을 실행하면 '상품' 탭을 만들어요.
 * 관리 화면: 웹 앱 주소
 * 상품 목록(JSON): 웹 앱 주소 + ?api=products
 *
 * 주문과 회원은 시트가 아니라 Supabase에 저장돼요. 설정은 supabase.sql 에 있어요.
 *
 * 이름이 _ 로 끝나는 함수는 화면(google.script.run)에서 부를 수 없어요.
 * 화면에서 부를 수 있는 함수는 모두 requireOwner_ 로 운영자인지 확인해요.
 */
var SHEET_ID = '1CGrPlf9R28V5P4HvH6ujHkkJk785G0xQpeEFCy6hjbE';
var TAB = '상품';
var HEAD = ['id', '상품명', '브랜드', '카테고리', '성별', '가격', '구매링크', '인기', '샘플', '등록시각', '썸네일', '세부카테고리', '매장', '무드', '홍보', '피부타입', '사이즈', '재고', '설명', '상품정보', '종류'];
// 구매링크 칸은 이제 쓰지 않지만, 예전 시트와 순서가 어긋나지 않게 남겨 뒀어요.
var OLD_COLS = 11; // 처음부터 있던 칸 수. 그 뒤의 칸은 새 코드를 처음 실행할 때 자동으로 생겨요.
// 매장과 카테고리. 바꾸면 운영자 화면(index.html)의 STORES도 똑같이 바꿔 주세요. 매장 이름은 사용자 사이트의 STORES와 같아야 해요.
var STORES = {
  '패션': ['아우터', '상의', '하의', '이너웨어', '액세서리'],
  '홈·리빙': ['가구', '조명', '주방', '소품'],
  '디지털': ['음향', '컴퓨터', '충전'],
  '뷰티': ['스킨케어', '메이크업', '바디케어', '향수']
};
var FASHION = '패션'; // 성별과 무드는 패션에만 있어요.
var MOODS = ['미니멀', '포근한', '빈티지', '스트릿'];
// 매장마다 골라 보는 이름: 뷰티는 피부 타입, 홈·리빙은 공간, 디지털은 쓰임새.
// 시트의 '피부타입' 칸에 '건성, 민감성'이나 '거실, 침실'처럼 쉼표로 적어요. (예전 시트와 맞추려고 칸 이름은 그대로 둬요)
var TAGS = { '뷰티': ['건성', '지성', '복합성', '민감성'], '홈·리빙': ['거실', '침실', '다이닝', '서재'], '디지털': ['업무·공부', '게임', '음악 감상', '이동 중'] };
// 세부 카테고리를 바꾸면 운영자 화면(index.html)과 사용자 사이트의 MENU도 똑같이 바꿔 주세요.
var SUBS = {
  '가구': ['소파', '의자', '테이블', '선반', '침대'],
  '조명': ['테이블 램프', '장스탠드', '펜던트 조명', '무드등'],
  '주방': ['컵', '그릇', '냄비', '커피용품'],
  '소품': ['시계', '화분', '러그', '향초', '거울'],
  '음향': ['헤드폰', '이어폰', '스피커', '마이크'],
  '컴퓨터': ['모니터', '키보드', '마우스', '거치대', '웹캠'],
  '충전': ['보조 배터리', '충전기', '케이블', '무선 충전기'],
  '아우터': ['코트', '패딩', '자켓', '가디건', '집업', '조끼'],
  '상의': ['티셔츠', '셔츠', '니트', '맨투맨', '후드'],
  '하의': ['데님', '슬랙스', '치노', '트레이닝', '반바지', '스커트'],
  '이너웨어': ['러닝', '드로즈', '캐미솔', '홈웨어'],
  '액세서리': ['모자', '머플러', '벨트', '가방', '양말'],
  '스킨케어': ['토너', '세럼', '크림', '클렌징', '선크림', '마스크팩'],
  '메이크업': ['립', '쿠션', '아이섀도', '마스카라', '블러셔'],
  '바디케어': ['바디워시', '바디로션', '핸드크림'],
  '향수': ['향수', '고체 향수', '미스트']
};
// 세부 카테고리 안의 더 작은 종류. 바꾸면 운영자 화면(index.html)의 KINDS와 사용자 사이트 MENU의 kinds도 똑같이 바꿔 주세요.
var KINDS = {
  '코트': ['롱코트', '숏코트', '더플코트', '트렌치코트'],
  '패딩': ['롱패딩', '숏패딩', '경량 패딩'],
  '자켓': ['블레이저', '데님 자켓', '가죽 자켓', '바람막이'],
  '가디건': ['라운드 가디건', '브이넥 가디건', '카라 가디건'],
  '집업': ['후드 집업', '니트 집업', '플리스 집업'],
  '조끼': ['패딩 조끼', '니트 조끼'],
  '티셔츠': ['반팔 티셔츠', '긴팔 티셔츠', '카라 티셔츠', '민소매'],
  '셔츠': ['옥스퍼드 셔츠', '체크 셔츠', '데님 셔츠', '블라우스'],
  '니트': ['라운드 니트', '브이넥 니트', '터틀넥'],
  '맨투맨': ['기본 맨투맨', '반집업 맨투맨', '기모 맨투맨'],
  '후드': ['기본 후드', '오버핏 후드', '기모 후드'],
  '데님': ['일자 데님', '와이드 데님', '슬림 데님', '부츠컷 데님'],
  '슬랙스': ['일자 슬랙스', '와이드 슬랙스', '테이퍼드 슬랙스'],
  '치노': ['일자 치노', '와이드 치노'],
  '트레이닝': ['조거 팬츠', '와이드 트레이닝', '트레이닝 세트'],
  '반바지': ['데님 반바지', '면 반바지', '트레이닝 반바지'],
  '스커트': ['미니스커트', '미디스커트', '롱스커트'],
  '러닝': ['민소매 러닝', '반팔 러닝'],
  '드로즈': ['면 드로즈', '기능성 드로즈'],
  '캐미솔': ['기본 캐미솔', '브라 캐미솔'],
  '홈웨어': ['파자마 세트', '홈웨어 상의', '홈웨어 하의'],
  '모자': ['볼캡', '비니', '버킷햇'],
  '머플러': ['울 머플러', '캐시미어 머플러', '스카프'],
  '벨트': ['가죽 벨트', '캔버스 벨트'],
  '가방': ['백팩', '숄더백', '크로스백', '토트백'],
  '양말': ['발목 양말', '중목 양말', '니삭스'],
  '소파': ['1인 소파', '2인 소파', '3인 이상 소파', '소파베드'],
  '의자': ['식탁 의자', '사무용 의자', '스툴'],
  '테이블': ['식탁', '책상', '사이드 테이블', '거실 테이블'],
  '선반': ['벽선반', '책장', '수납장'],
  '침대': ['싱글 침대', '퀸 침대', '매트리스'],
  '테이블 램프': ['침실 램프', '책상 스탠드'],
  '장스탠드': ['우드 장스탠드', '메탈 장스탠드'],
  '펜던트 조명': ['식탁 조명', '거실 조명'],
  '무드등': ['충전식 무드등', '수면등'],
  '컵': ['머그컵', '유리컵', '텀블러'],
  '그릇': ['접시', '밥공기와 국그릇', '볼'],
  '냄비': ['무쇠 냄비', '스테인리스 냄비', '프라이팬'],
  '커피용품': ['드리퍼', '커피 그라인더', '커피 주전자'],
  '시계': ['벽시계', '탁상시계'],
  '화분': ['토분', '도자기 화분', '화분 받침'],
  '러그': ['거실 러그', '발매트'],
  '향초': ['캔들', '디퓨저', '인센스'],
  '거울': ['전신 거울', '탁상 거울', '벽거울'],
  '헤드폰': ['무선 헤드폰', '유선 헤드폰', '게이밍 헤드셋'],
  '이어폰': ['무선 이어폰', '유선 이어폰'],
  '스피커': ['블루투스 스피커', '북쉘프 스피커', '사운드바'],
  '마이크': ['USB 마이크', '핀 마이크'],
  '모니터': ['사무용 모니터', '게이밍 모니터', '휴대용 모니터'],
  '키보드': ['기계식 키보드', '저소음 키보드', '무선 키보드'],
  '마우스': ['무선 마우스', '게이밍 마우스', '버티컬 마우스'],
  '거치대': ['노트북 거치대', '모니터 받침대', '태블릿 거치대'],
  '웹캠': ['풀HD 웹캠', '4K 웹캠'],
  '보조 배터리': ['5000mAh', '10000mAh', '20000mAh 이상'],
  '충전기': ['1포트 충전기', '멀티 충전기', '차량용 충전기'],
  '케이블': ['USB-C 케이블', '라이트닝 케이블', '멀티 케이블'],
  '무선 충전기': ['충전 패드', '충전 거치대'],
  '토너': ['보습 토너', '진정 토너', '토너 패드'],
  '세럼': ['수분 세럼', '비타민 세럼', '탄력 세럼'],
  '크림': ['수분 크림', '진정 크림', '아이크림'],
  '클렌징': ['클렌징 폼', '클렌징 오일', '클렌징 워터'],
  '선크림': ['로션형 선크림', '선스틱', '선쿠션'],
  '마스크팩': ['시트 마스크', '워시오프 팩', '수면 팩'],
  '립': ['립스틱', '틴트', '립밤'],
  '쿠션': ['매트 쿠션', '글로우 쿠션'],
  '아이섀도': ['싱글 섀도', '섀도 팔레트'],
  '마스카라': ['롱래시 마스카라', '볼륨 마스카라'],
  '블러셔': ['파우더 블러셔', '크림 블러셔'],
  '바디워시': ['보습 바디워시', '바디 스크럽'],
  '바디로션': ['보습 로션', '바디 오일'],
  '핸드크림': ['고보습 핸드크림', '향 핸드크림'],
  '향수': ['플로럴 향수', '시트러스 향수', '우디 향수'],
  '고체 향수': ['플로럴 고체 향수', '우디 고체 향수'],
  '미스트': ['바디 미스트', '헤어 미스트']
};
var GENDERS = ['남성', '여성', '공용'];
var SB_URL = 'https://ocdfhsowwmfjlwccwetk.supabase.co';
var SB_KEY = 'sb_publishable_0sNHyCt8Skyb6BRWlaez4w_RkrxoJje'; // 사이트에도 쓰는 공개용 키예요. 비밀 열쇠는 여기에 적지 마세요.
var MAX_IMG = 49000; // 시트 한 칸에는 50,000자까지만 들어가요.

/* ---------- 웹 앱 ---------- */

function doGet(e) {
  if (e && e.parameter && e.parameter.api === 'products') {
    return ContentService.createTextOutput(JSON.stringify({ products: readAll_(sheet_()) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('윤님 운영자')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- 결제 서버(Supabase의 pay 함수)가 부르는 재고 창구 ----------
   결제를 승인하기 직전에 재고를 미리 빼고(take), 결제가 안 되면 되돌려요(give).
   재고 열쇠(STOCK_KEY)가 맞을 때만 일해요. 열쇠는 makeStockKey를 한 번 실행하면 생겨요. */
function doPost(e) {
  var out;
  try {
    var q = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var key = PropertiesService.getScriptProperties().getProperty('STOCK_KEY') || '';
    if (!key || typeof q.key !== 'string' || !same_(q.key, key)) throw new Error('BAD_KEY');
    if (q.act !== 'take' && q.act !== 'give') throw new Error('BAD_ACT');
    out = moveStock_(q.act, q.items);
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err).slice(0, 200) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function same_(a, b) {
  if (a.length !== b.length) return false;
  var d = 0;
  for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// items: [{ id, n }]. 같은 상품이 여러 줄이면(사이즈가 달라도) 합쳐서 세요. 재고 칸이 비어 있으면 세지 않아요.
function moveStock_(act, items) {
  if (!Array.isArray(items) || !items.length || items.length > 50) throw new Error('BAD_ITEMS');
  var want = {};
  items.forEach(function (x) {
    var n = Number(x && x.n);
    if (!x || typeof x.id !== 'string' || !/^\d+$/.test(String(n)) || n < 1 || n > 99) throw new Error('BAD_ITEMS');
    want[x.id] = (want[x.id] || 0) + n;
  });
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('BUSY');
  try {
    var sh = sheet_(), rows = rows_(sh), at = {}, short = [];
    rows.forEach(function (r, i) { if (r[0] !== '') at[String(r[0])] = { row: i + 2, v: r[17] }; });
    var plan = Object.keys(want).map(function (id) {
      var c = at[id];
      if (!c) { short.push({ id: id, left: 0 }); return null; }
      var v = String(c.v).trim();
      if (v === '' || isNaN(Number(v))) return null; // 재고를 세지 않는 상품
      var left = Math.max(0, Math.floor(Number(v)));
      if (act === 'take' && left < want[id]) short.push({ id: id, left: left });
      return { row: c.row, next: act === 'take' ? left - want[id] : left + want[id] };
    }).filter(Boolean);
    if (short.length) return { ok: false, error: 'SHORT', short: short };
    plan.forEach(function (x) { sh.getRange(x.row, 18).setValue(x.next); });
    SpreadsheetApp.flush();
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

// 편집기에서 한 번만 실행해요. 실행 로그에 나온 재고 열쇠를 Supabase의 STOCK_KEY 비밀값에 붙여 넣어요.
// 다시 실행하면 열쇠가 바뀌니까 Supabase에도 새 열쇠를 다시 넣어야 해요.
function makeStockKey() {
  requireOwner_();
  var key = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('STOCK_KEY', key);
  console.log('재고 열쇠: ' + key);
}

/* ---------- 화면에서 부르는 함수 ---------- */

function adminLoad() {
  return locked_(function (sh) { fillIds_(sh); });
}

function adminSave(input) {
  return locked_(function (sh) {
    var p = check_(input);
    if (p.id) {
      var row = findRow_(sh, p.id);
      var old = toProduct_(sh.getRange(row, 1, 1, HEAD.length).getValues()[0]);
      p.t = old.t;
      if (!p.img) p.img = old.img;
      p.url = old.url;
      writeRow_(sh, row, p);
    } else {
      p.id = newId_();
      p.t = Date.now();
      writeRow_(sh, sh.getLastRow() + 1, p);
    }
  });
}

function adminSetPop(id, on) { return setFlag_(id, '인기', on); }

function adminSetAd(id, on) { return setFlag_(id, '홍보', on); }

function adminDelete(id) {
  return locked_(function (sh) { removeRow_(sh, findRow_(sh, id)); });
}

function adminDeleteSamples() {
  return locked_(function (sh) {
    var rows = rows_(sh);
    for (var i = rows.length - 1; i >= 0; i--) {
      if (isTrue_(rows[i][HEAD.indexOf('샘플')])) removeRow_(sh, i + 2);
    }
  });
}

/* ---------- 주문 관리, 회원 관리 ---------- */

// 연결 열쇠는 코드가 아니라 스크립트 속성에만 저장해요.
function adminShopLoad() {
  requireOwner_();
  return shop_('load', {});
}

function adminShopConnect(key) {
  requireOwner_();
  key = String(key || '').trim();
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error('연결 열쇠가 올바르지 않아요. SQL 결과에 나온 글자 64개를 그대로 붙여 넣어 주세요.');
  var data = callShop_(key, 'load', {});
  if (data.needKey) throw new Error('열쇠가 맞지 않아요. 가장 마지막에 나온 열쇠인지 확인해 주세요.');
  PropertiesService.getScriptProperties().setProperty('SHOP_KEY', key);
  return data;
}

// 배너 사진. 설정은 banners.sql 에 있어요.
function adminBanner(act, args) {
  requireOwner_();
  if (['load', 'save', 'link', 'remove'].indexOf(act) < 0) throw new Error('알 수 없는 요청이에요.');
  args = args || {};
  if (act === 'save' && (String(args.img || '').length > 400000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+\/]+=*$/.test(args.img))) throw new Error('사진이 너무 크거나 형식이 맞지 않아요.');
  if (args.link && !/^(#[A-Za-z0-9?=&%._~-]{1,200}|https:\/\/[^\s"<>]{1,490})$/.test(args.link)) throw new Error('링크는 https://로 시작하는 주소여야 해요.');
  var data = shop_(act, args, 'yunnim_banner_call');
  if (!data.needKey && !data.links) throw new Error('배너 링크 설정이 아직 없어요. Supabase에서 새 배너 SQL을 실행해 주세요.');
  return data;
}
function adminShopDo(act, args) {
  requireOwner_();
  if (['ship', 'status', 'ban', 'unban', 'remove', 'samples', 'clearSamples'].indexOf(act) < 0) throw new Error('알 수 없는 요청이에요.');
  return shop_(act, args || {});
}

// 편집기에서 한 번 실행하면 외부 연결 권한을 물어봐요. 허용해야 주문과 회원을 불러올 수 있어요.
function connectTest() {
  requireOwner_();
  var d = shop_('load', {});
  console.log(d.needKey ? '권한은 됐어요. 이제 새 버전으로 배포하고, 운영자 페이지에 연결 열쇠를 넣어 주세요.' : '연결됐어요. 주문 ' + d.orders.length + '개, 회원 ' + d.memberCount + '명');
}

function shop_(act, args, fn) {
  var key = PropertiesService.getScriptProperties().getProperty('SHOP_KEY');
  return callShop_(key || '', act, args, fn);
}

function callShop_(key, act, args, fn) {
  var res;
  try {
    res = UrlFetchApp.fetch(SB_URL + '/rest/v1/rpc/' + (fn || 'yunnim_admin_call'), {
      method: 'post', contentType: 'application/json', headers: { apikey: SB_KEY },
      payload: JSON.stringify({ k: key, act: act, a: args }), muteHttpExceptions: true
    });
  } catch (e) {
    if (/permission|권한|authoriz|script\.external_request/i.test(String(e && e.message))) throw new Error('외부 연결 권한이 없어요. Apps Script 편집기에서 connectTest를 한 번 실행하고 권한을 허용해 주세요.');
    throw new Error('회원 정보 저장소에 연결하지 못했어요. 잠시 후 다시 해 주세요.');
  }
  var data = null;
  try { data = JSON.parse(res.getContentText()); } catch (e) {}
  if (res.getResponseCode() === 200 && data) return data;
  var m = String((data && data.message) || '');
  if (m === 'BAD_KEY') return { needKey: true, orders: [], members: [], memberCount: 0 };
  if (data && data.code === 'PGRST202') throw new Error(fn ? '배너 설정이 아직 없어요. Supabase에서 배너 SQL을 먼저 실행해 주세요.' : 'Supabase 설정이 아직 없어요. supabase.sql을 먼저 실행해 주세요.');
  if (data && data.code === 'P0001' && m) throw new Error(m);
  throw new Error('회원 정보 저장소에서 오류가 났어요. 잠시 후 다시 해 주세요.');
}

/* ---------- 처음 한 번 실행 ---------- */

function setup() {
  requireOwner_();
  var ss = SpreadsheetApp.openById(SHEET_ID);
  if (ss.getSheetByName(TAB)) {
    console.log('이미 "' + TAB + '" 탭이 있어서 아무것도 바꾸지 않았어요.');
    return;
  }
  var first = ss.getSheets()[0];
  var sh = first.getLastRow() === 0 ? first.setName(TAB) : ss.insertSheet(TAB);
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
  sh.setFrozenRows(1);
  samples_().forEach(function (p, i) { writeRow_(sh, i + 2, p); });
  console.log('"' + TAB + '" 탭을 만들고 샘플 상품을 넣었어요.');
}

/* ---------- 내부 함수 ---------- */

function requireOwner_() {
  var owner = Session.getEffectiveUser().getEmail();
  if (!owner || Session.getActiveUser().getEmail() !== owner) throw new Error('NOT_OWNER');
}

// 운영자 확인 -> 잠금 -> 작업 -> 최신 목록 돌려주기
function locked_(work) {
  requireOwner_();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new Error('다른 저장이 진행 중이에요. 잠시 후 다시 해 주세요.');
  try {
    var sh = sheet_();
    work(sh);
    SpreadsheetApp.flush();
    return readAll_(sh);
  } finally {
    lock.releaseLock();
  }
}

function setFlag_(id, col, on) {
  return locked_(function (sh) { sh.getRange(findRow_(sh, id), HEAD.indexOf(col) + 1).setValue(on === true); });
}

function sheet_() {
  var sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName(TAB);
  if (!sh) throw new Error('시트에 "' + TAB + '" 탭이 없어요. Apps Script에서 setup을 한 번 실행해 주세요.');
  var lack = HEAD.length - sh.getMaxColumns();
  if (lack > 0) sh.insertColumnsAfter(sh.getMaxColumns(), lack);
  var head = sh.getRange(1, 1, 1, HEAD.length).getValues()[0];
  // 예전에 만든 시트라면 맨 끝에 없는 칸의 제목을 채워요. 기존 상품은 그대로예요.
  var n = HEAD.length;
  while (n > OLD_COLS && head[n - 1] === '') n--;
  if (n < HEAD.length && head.slice(0, n).join('|') === HEAD.slice(0, n).join('|')) {
    sh.getRange(1, n + 1, 1, HEAD.length - n).setValues([HEAD.slice(n)]).setFontWeight('bold');
    head = HEAD.slice();
  }
  if (head.join('|') !== HEAD.join('|')) throw new Error('"' + TAB + '" 탭의 첫 줄(제목 줄)이 바뀌었어요. 순서를 되돌려 주세요: ' + HEAD.join(', '));
  return sh;
}

function rows_(sh) {
  var n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, HEAD.length).getValues() : [];
}

function readAll_(sh) {
  return rows_(sh).map(toProduct_).filter(function (p) { return p.id && p.name; });
}

function toProduct_(r) {
  var p = {
    id: String(r[0]), name: String(r[1]), brand: String(r[2]), cat: String(r[3]), gender: String(r[4]) || '공용',
    price: Number(r[5]) || 0, url: String(r[6]), pop: isTrue_(r[7]),
    t: r[9] ? new Date(r[9]).getTime() || 0 : 0
  };
  if (isTrue_(r[8])) p.sample = true;
  if (r[10]) p.img = String(r[10]);
  if (r[11]) p.sub = String(r[11]).trim();
  p.store = String(r[12]).trim() || FASHION; // 매장 칸이 비어 있으면 패션이에요.
  if (r[13]) p.mood = String(r[13]).trim();
  if (isTrue_(r[14])) p.ad = true;
  if (r[15]) p.skin = String(r[15]).trim();
  if (r[16]) p.sizes = String(r[16]).trim();
  if (String(r[17]).trim() !== '' && !isNaN(Number(r[17]))) p.stock = Math.max(0, Math.floor(Number(r[17]))); // 비어 있으면 재고를 세지 않아요.
  if (r[18]) p.desc = String(r[18]);
  if (r[19]) p.info = String(r[19]);
  if (r[20]) p.kind = String(r[20]).trim();
  return p;
}

function isTrue_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }

// 앞에 ' 를 붙이면 =로 시작하는 글자나 숫자 같은 이름도 글자 그대로 저장돼요.
function text_(s) { return s ? "'" + s : ''; }

function writeRow_(sh, row, p) {
  if (row > sh.getMaxRows()) sh.insertRowAfter(sh.getMaxRows());
  sh.getRange(row, 1, 1, HEAD.length).setValues([[
    text_(p.id), text_(p.name), text_(p.brand), p.cat, p.gender, p.price, text_(p.url),
    !!p.pop, !!p.sample, new Date(p.t), p.img || '', p.sub || '',
    p.store || FASHION, p.mood || '', !!p.ad, p.skin || '',
    text_(p.sizes), typeof p.stock === 'number' ? p.stock : '', text_(p.desc), text_(p.info), text_(p.kind)
  ]]);
}

// 고정된 제목 줄만 남기고 모두 지울 수는 없어서, 마지막 한 줄은 내용만 비워요.
function removeRow_(sh, row) {
  if (sh.getMaxRows() <= 2) sh.getRange(row, 1, 1, HEAD.length).clearContent();
  else sh.deleteRow(row);
}

function findRow_(sh, id) {
  var rows = rows_(sh);
  for (var i = 0; i < rows.length; i++) if (id && String(rows[i][0]) === String(id)) return i + 2;
  throw new Error('시트에서 이 상품을 찾지 못했어요. 페이지를 새로 열어 주세요.');
}

function newId_() { return 'p' + Utilities.getUuid().replace(/-/g, '').slice(0, 12); }

// 시트에 직접 적어 넣은 줄에 id와 등록시각을 채워요.
function fillIds_(sh) {
  rows_(sh).forEach(function (r, i) {
    if (r[0] || !r[1]) return;
    sh.getRange(i + 2, 1).setValue(text_(newId_()));
    if (!r[9]) sh.getRange(i + 2, 10).setValue(new Date());
  });
}

function check_(q) {
  q = q || {};
  var s = function (v, max) { return String(v == null ? '' : v).trim().slice(0, max); };
  var p = {
    id: s(q.id, 40), name: s(q.name, 80), brand: s(q.brand, 40), cat: s(q.cat, 20), sub: s(q.sub, 20), kind: s(q.kind, 20), gender: s(q.gender, 10),
    price: Math.max(0, Math.round(Number(q.price) || 0)), url: '', pop: q.pop === true,
    store: s(q.store, 20) || FASHION, mood: s(q.mood, 10), skin: s(q.skin, 60), ad: q.ad === true, img: q.img ? String(q.img) : '',
    sizes: s(q.sizes, 200), desc: s(q.desc, 3000), info: s(q.info, 2000)
  };
  var stock = s(q.stock, 10);
  if (stock !== '' && !/^\d{1,5}$/.test(stock)) throw new Error('재고는 0부터 99999까지의 숫자로 적어 주세요.');
  if (stock !== '') p.stock = Number(stock);
  p.sizes = p.sizes.split(',').map(function (v) { return v.trim(); }).filter(function (v, i, all) { return v && all.indexOf(v) === i; }).join(', ');
  if (!p.name || !p.brand) throw new Error('상품명과 브랜드를 입력해 주세요.');
  if (!STORES.hasOwnProperty(p.store)) throw new Error('매장이 올바르지 않아요.');
  if (p.store !== FASHION) { p.mood = ''; p.gender = '공용'; }
  if (!TAGS[p.store]) p.skin = '';
  p.skin = p.skin.split(',').map(function (v) { return v.trim(); }).filter(String).join(', ');
  if (p.skin && p.skin.split(', ').some(function (v) { return TAGS[p.store].indexOf(v) < 0; })) throw new Error('피부 타입이나 공간, 쓰임새가 올바르지 않아요.');
  if (p.mood && MOODS.indexOf(p.mood) < 0) throw new Error('무드가 올바르지 않아요.');
  if (STORES[p.store].indexOf(p.cat) < 0 || GENDERS.indexOf(p.gender) < 0) throw new Error('카테고리나 성별이 올바르지 않아요.');
  if (p.sub && (SUBS[p.cat] || []).indexOf(p.sub) < 0) throw new Error('세부 카테고리가 카테고리와 맞지 않아요.');
  if (p.kind && (KINDS[p.sub] || []).indexOf(p.kind) < 0) throw new Error('종류가 세부 카테고리와 맞지 않아요.');
  if (p.img && (p.img.length > MAX_IMG || !/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(p.img))) throw new Error('이미지가 너무 크거나 형식이 맞지 않아요.');
  return p;
}

function samples_() {
  return [
    ["s1", "울 블렌드 싱글 코트", "모노웍스", "아우터", "남성", 189000, "https://example.com/shop/1", 1766000000000, "코트"],
    ["s2", "오버핏 옥스포드 셔츠", "라인앤코", "상의", "남성", 59000, "https://example.com/shop/2", 1765999940000, "셔츠"],
    ["s3", "코튼 크루넥 니트", "온결", "상의", "여성", 69000, "https://example.com/shop/3", 1765999880000, "니트"],
    ["s4", "와이드 치노 팬츠", "페어데이", "하의", "남성", 62000, "https://example.com/shop/4", 1765999820000, "치노"],
    ["s5", "스트레이트 데님 팬츠", "모노웍스", "하의", "여성", 68000, "https://example.com/shop/5", 1765999760000, "데님"],
    ["s6", "경량 패딩 베스트", "라인앤코", "아우터", "여성", 99000, "https://example.com/shop/6", 1765999700000, "조끼"],
    ["s7", "램스울 머플러", "온결", "액세서리", "공용", 39000, "https://example.com/shop/7", 1765999640000, "머플러"],
    ["s8", "레더 벨트", "페어데이", "액세서리", "공용", 45000, "https://example.com/shop/8", 1765999580000, "벨트"],
    ["s9", "더블 브레스티드 트렌치", "모노웍스", "아우터", "여성", 159000, "https://example.com/shop/9", 1765999520000, "코트"],
    ["s10", "코튼 러닝 3팩", "온결", "이너웨어", "남성", 29000, "https://example.com/shop/10", 1765999460000, "러닝"],
    ["s11", "소프트 모달 캐미솔", "라인앤코", "이너웨어", "여성", 25000, "https://example.com/shop/11", 1765999400000, "캐미솔"],
    ["s12", "무봉제 드로즈 2팩", "페어데이", "이너웨어", "남성", 27000, "https://example.com/shop/12", 1765999340000, "드로즈"]
  ].map(function (r) {
    return { id: r[0], name: r[1], brand: r[2], cat: r[3], gender: r[4], price: r[5], url: r[6], t: r[7], sub: r[8], pop: true, sample: true };
  });
}
