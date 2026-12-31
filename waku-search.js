// 상품 데이터와 분리한 검색 인덱스. 목록을 편집한 뒤 prepare를 다시 호출합니다.
window.WakuSearch = (function () {
  const index = new WeakMap();
  const related = [
    ['바인더', '카드앨범 카드집 카드북 카드보관함 카드수납 포카 tcg binder'],
    ['포켓몬', '포켓몬스터 pokemon'],
    ['휴대폰', '스마트폰 핸드폰'],
    ['가리개', '햇빛 햇볕 차양막'],
    ['스테이플러', '호치키스 스테플러'],
    ['팔굽혀펴기', '푸시업 푸쉬업'],
    ['원격조정', '원격조종'],
    ['펜치', '뺀찌 플라이어']
  ];
  function clean(value) {
    return String(value || '').normalize('NFKC').toLowerCase()
      .replace(/<[^>]*>/g, ' ').replace(/×/g, 'x').replace(/(\d),(?=\d)/g, '$1')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
      .replace(/계란/g, '달걀').replace(/야채/g, '채소').replace(/컷터/g, '커터')
      .replace(/뒤짚/g, '뒤집').replace(/짚게/g, '집게').replace(/스테인리스|스텐레스/g, '스텐');
  }
  function build(p) {
    const id = clean(p.id).replace(/ /g, '');
    const series = clean(p.series);
    const number = (series.match(/(?:쇼츠|shorts?)\s*(\d+)/) || [])[1];
    const sellers = Object.keys(p.offers || {}).filter(k => p.offers[k]);
    if (p.link) sellers.push(p.btn || '쿠팡');
    const name = clean(p.name).replace(/ /g, '');
    const extras = related.filter(([key]) => name.includes(key)).map(([,words]) => words);
    const fields = [p.name, p.keywords, p.cat, p.detail, series, id, ...extras, ...sellers];
    const text = fields.map(s => clean(s).replace(/ /g, '')).join(' ');
    const record = { id, number, text };
    index.set(p, record);
    return record;
  }
  function prepare(products) { products.forEach(build); }
  function find(products, query, category) {
    const q = clean(query);
    const inCategory = p => !category || category === '전체' || p.cat === category;
    if (!q) return products.filter(inCategory);
    const read = p => index.get(p) || build(p);
    const key = q.replace(/ /g, '').replace(/^(?:상품번호|제품번호)/, '').replace(/번$/, '');
    const exact = products.filter(p => read(p).id === key);
    if (exact.length) return exact;
    const short = key.match(/^(?:쇼츠|shorts?)?(\d+)$/);
    if (short) {
      const matches = products.filter(p => read(p).number === short[1]);
      if (matches.length) return matches;
    }
    const terms = q.replace(/(포켓몬스터|포켓몬|바인더|카드|보관함?|수납|앨범|\d+[장칸])/g, ' $1 ')
      .trim().split(/ +/);
    return products.filter(p => inCategory(p) && terms.every(t => read(p).text.includes(t)));
  }
  return { prepare, find };
})();
