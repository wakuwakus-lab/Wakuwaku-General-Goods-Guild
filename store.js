'use strict';
(() => {
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/["'&<>]/g,c=>({"'":'&#39;','"':'&quot;','&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const icons={
  search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  bag:'<path d="M4 8h16l1 13H3zM8 10V6a4 4 0 0 1 8 0v4"/>',
  x:'<path d="m6 6 12 12M6 18 18 6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  heart:'<path d="M12 21 4 13C-2 7 6-1 12 6c6-7 14 1 8 7z"/>',
  share:'<circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10 6-4M9 14l6 4"/>',
  play:'<rect x="2" y="5" width="20" height="14" rx="4" fill="currentColor"/><path d="M10 9v6l5-3z" fill="white" stroke="white"/>',
  arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',back:'<path d="M19 12H5m6-6-6 6 6 6"/>',
  check:'<path d="m4 13 5 5L20 6"/>'
};
function icon(key){return '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+icons[key]+'</svg>'}
const shops={'쿠팡':'coupang','알리':'ali','네이버':'naver'};
const patterns={
 '알리':/^https:\/\/s\.click\.aliexpress\.com\/e\/[\w-]+(?:\?[^\s"'<>]+)?$/,
 '쿠팡':/^https:\/\/link\.coupang\.com\/a\/[\w-]+(?:\?[^\s"'<>]+)?$/,
 '네이버':/^https:\/\/naver\.me\/[\w-]+(?:\?[^\s"'<>]+)?$/
};
const source=(p,k)=>(p.btn||'쿠팡')===k?p.link:p.offers?.[k];
const stores=p=>Object.keys(shops).filter(k=>typeof source(p,k)==='string' && patterns[k].test(source(p,k)));
const available=p=>stores(p).length>0;
const cats=['전체','컴퓨터/전자','가전/디지털','홈/리빙','게임/취미','패션/의류','뷰티/헬스','식품/음료','자동차/공구','도서/문구','반려동물','스포츠/아웃도어','유아/출산'];
const params=new URLSearchParams(location.search);
const dashboard=params.get('managerData')==='1'&&window.self!==window.top;
const num=x=>Number.isSafeInteger(x)&&x>=0?x:0;
const fmt=x=>num(x).toLocaleString('ko-KR');
let clicks={},likes={},ready=false,loaded=false,db=null;
const total=p=>num(clicks[p.id]);
const lookup=id=>products.find(p=>p.id.toLowerCase()===String(id).toLowerCase());
const addOns=fetch('./catalog.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('catalog');return r.json()}).then(rows=>{
 if(!Array.isArray(rows))throw Error('catalog');
 const seen=new Set(products.map(i=>i.id.toLowerCase()));
 const additions=rows.filter(p=>{
  if(!p||typeof p.id!=='string'||!/^[a-z]\d{1,6}$/i.test(p.id)||seen.has(p.id.toLowerCase())||!p.name||!cats.slice(1).includes(p.cat)||!available(p))return false;
  if(['name','price','series','detail','keywords','img','emoji','btn','link'].some(k=>p[k]!=null&&typeof p[k]!=='string'))return false;
  seen.add(p.id.toLowerCase());return true;
 }).sort((a,b)=>num(b.createdAt)-num(a.createdAt));
 products.unshift(...additions);
 loaded=true;
}).catch(()=>{if(!dashboard)$('hint').textContent='추가 상품을 불러오지 못했어요. 잠시 후 새로고침해 주세요.'});
window.getWakuDashboard=()=>loaded?{products,clicks,byShop:clicks._shops||{},ready}:null;
function sync(){
 if(!window.firebase?.database){
  if(document.readyState!=='complete')window.addEventListener('load',sync,{once:true});
  return;
 }
 try{
  firebase.initializeApp(window.wakuConfig);
  db=firebase.database();
  db.ref('clicks').on('value',s=>{clicks=s.val()||{};ready=true;if(!dashboard)refreshCounts(true)},()=>{ready=false});
  if(!dashboard)db.ref('likes').on('value',s=>{likes=s.val()||{};refreshCounts(false)});
 }catch{db=null}
}
if(dashboard){document.body.hidden=true;document.addEventListener('DOMContentLoaded',sync,{once:true});return}
const read=k=>{try{const v=JSON.parse(localStorage.getItem('waku_'+k));return Array.isArray(v)?[...new Set(v.filter(i=>typeof i==='string'))]:[]}catch{return []}};
const save=(k,v)=>{try{localStorage.setItem('waku_'+k,JSON.stringify(v))}catch{}};
let cart=read('cart'),myLikes=read('likes'),recent=read('recent');
function readChoices(){
 try{
  const values=JSON.parse(localStorage.getItem('waku_cartStores'));
  return new Map(Array.isArray(values)?values.filter(row=>Array.isArray(row)&&cart.includes(row[0])&&Object.hasOwn(shops,row[1])):[]);
 }catch{return new Map()}
}
let cartStores=readChoices();
const saveChoices=()=>save('cartStores',[...cartStores]);
let cat='전체',limit=20,selected=null,dialogMode='',timer,sortTick;
const toast=message=>{const out=$('toast');($('panel').open?$('panel'):document.body).append(out);out.hidden=false;out.textContent=message;clearTimeout(timer);timer=setTimeout(()=>out.hidden=true,2350)};
function remember(p){
 recent=[p.id,...recent.filter(id=>id!==p.id)].slice(0,24);save('recent',recent);
}
function changed(key,id,delta) {
 if(!db)return;
 db.ref(key+'/'+id).transaction(v=>Math.max(0,num(v)+delta)).catch(()=>toast('집계 서버에 연결하지 못했습니다.'));
}
function record(p,shop) {
 remember(p);
 if(!db||!stores(p).includes(shop))return;
 const step=()=>firebase.database.ServerValue.increment(1);
 const ref=db.ref('clicks');
 ref.update({[p.id]:step(),['_shops/'+p.id+'/'+shops[shop]]:step()})
   .catch(()=>changed('clicks',p.id,1));
}
function toggleLike(p){
 const liked=myLikes.includes(p.id);
 myLikes=liked?myLikes.filter(i=>i!==p.id):myLikes.concat(p.id);
 save('likes',myLikes);
 if(db)changed('likes',p.id,liked?-1:1);
 else likes[p.id]=Math.max(0,num(likes[p.id])+(liked?-1:1));
 refreshCounts(false);
}
function refreshCounts(reorder){
 if(reorder&&$('sort').value==='pop'){
  clearTimeout(sortTick);sortTick=setTimeout(renderList,300);
 }
 document.querySelectorAll('[data-clicks]').forEach(n=>{n.textContent=ready?'링크 클릭 '+fmt(clicks[n.dataset.clicks])+'회':'링크 클릭 —'});
 document.querySelectorAll('[data-act="like"]').forEach(btn=>{
  const yes=myLikes.includes(btn.dataset.id);
  btn.setAttribute('aria-pressed',String(yes));btn.classList.toggle('liked',yes);
  btn.querySelector('span').textContent=fmt(likes[btn.dataset.id]);
 });
}
// 쿠폰과 결제 조건이 반영되기 전, 해당 옵션에서 확인한 판매가입니다.
const references={G31:{won:232800,asOf:'2026.12.31',option:'64 grids'}};
const mainStore=p=>p.btn||'쿠팡';
function priceWon(p,shop=mainStore(p)){
 const primary=shop===mainStore(p);
 const value=p.prices?.[shop]??(primary?p.price:null);
 if(typeof value!=='string'&&typeof value!=='number')return null;
 const s=String(value).replace(/\s/g,'');
 if(s==='판매처에서확인'||!s)return primary?references[p.id]?.won??null:null;
 if(!/^[₩￦]?(?:\d+|\d{1,3}(?:,\d{3})+)원?$/.test(s))return null;
 const amount=Number(s.replace(/[^0-9]/g,''));
 return Number.isSafeInteger(amount)&&amount>0?amount:null;
}
function cartStore(p){
 const valid=stores(p),chosen=cartStores.get(p.id);
 if(valid.includes(chosen))return chosen;
 return valid.includes(mainStore(p))||!valid.length?mainStore(p):valid[0];
}
const cartWon=p=>priceWon(p,cartStore(p));
function cartQuote(items){
 const amounts=items.map(cartWon);
 const missing=amounts.filter(n=>n===null).length;
 const total=amounts.reduce((a,b)=>a+(b??0),0);
 const known=items.length-missing;
 const label=known?'예상 합계 '+fmt(total)+'원':'가격 확인 필요';
 const extra=missing&&known?' · '+missing+'개 가격 미정':'';
 return {total,missing,known,label,extra};
}
function estimateBox(items){
 if(!items.length)return '';
 const r=cartQuote(items);
 const note=r.missing?'가격 확인이 필요한 상품 '+r.missing+'개는 합계에서 제외했어요. ':'';
 const waiting=items.filter(p=>!available(p)&&cartWon(p)!==null).length;
 return '<div class="cart-quote"><div><span>'+(r.known?'예상 합계':'담은 상품')+' · '+items.length+'개</span><strong>'+(r.known?fmt(r.total)+'원':'가격 확인 필요')+'</strong></div><p>'+
 note+(waiting?'링크 준비 중인 상품 '+waiting+'개의 표시 가격을 포함했어요. ':'')+
 '상품별 1개 기준이며 배송비와 추가 할인은 제외됩니다.</p></div>';
}
const amountBadge=document.createElement('small');
amountBadge.id='amountBadge';amountBadge.setAttribute('aria-live','polite');
$('cartBtn').append(amountBadge);
function cartState(){
 const items=cart.map(lookup).filter(Boolean);
 $('cartCount').textContent=items.length;
 const r=cartQuote(items);
 amountBadge.hidden=!items.length;
 amountBadge.textContent=items.length?(r.known?'예상 '+fmt(r.total)+'원'+(r.missing?' + 미정':''):'가격 확인 필요'):'';
 $('cartBtn').classList.toggle('has-items',items.length>0);
 document.querySelectorAll('[data-act="bag"]').forEach(n=>{
  const yes=cart.includes(n.dataset.id);
  n.setAttribute('aria-pressed',String(yes));n.setAttribute('aria-label',n.dataset.id+(yes?' 장바구니에서 빼기':' 장바구니 담기'));
  n.innerHTML=icon(yes?'check':'bag')+(n.closest('.big')?(yes?'담김':'담기'):'');
 });
}
function addOrRemove(p){
 const remove=cart.includes(p.id);
 cart=remove?cart.filter(k=>k!==p.id):cart.concat(p.id);
 if(remove)cartStores.delete(p.id);
 else{
  remember(p);
  const filter=$('seller').value;
  if(stores(p).includes(filter))cartStores.set(p.id,filter);
 }
 saveChoices();
 save('cart',cart);cartState();if($('panel').open)openList(dialogMode);
 const items=cart.map(lookup).filter(Boolean),r=cartQuote(items);
 toast(items.length?(remove?'상품 제외 · ':'담기 완료 · ')+r.label+r.extra:'장바구니가 비었어요.');
}
function image(p,priority=false){
 const fallback='<span class="emoji" aria-hidden="true">'+esc(p.emoji||'📦')+'</span>';
 const valid=/^https:\/\/[^\s"<>]+$/i.test(p.img||'')||(/^img\/[^"<>]+$/i.test(p.img||'')&&!p.img.includes('..'));
 return valid?'<img alt="'+esc(p.id==='G31'?'8행 8열 카드 수납 예시':p.name)+'" src="'+esc(p.img)+'"'+(priority?' fetchpriority="high"':' loading="lazy"')+' decoding="async">':fallback;
}
document.addEventListener('error',e=>{
 const n=e.target;
 if(n.tagName==='IMG'&&n.closest('[data-product]')){
  const f=document.createElement('span');f.className='emoji';f.textContent='📦';n.replaceWith(f);
 }
},true);
function sellerAmount(p,k){
 const n=priceWon(p,k);
 return n!==null?fmt(n)+'원':k===mainStore(p)&&p.price==='주문제작'?'주문제작':'가격 확인';
}
function retailers(p){
 const list=stores(p);
 if(!list.length)return price(p)+'<div class="shops"><span class="blocked">링크 준비 중</span></div>';
 const links=list.map(k=>{
  const amount=sellerAmount(p,k);
  return '<a class="seller '+shops[k]+'" href="'+esc(source(p,k))+'" data-id="'+p.id+'" data-shop="'+k+
    '" rel="sponsored noopener" target="_blank" aria-label="'+esc(p.id+' '+k+' '+amount+' 상품 보기 (새 탭)')+'">'+
    '<span>'+k+icon('arrow')+'</span><strong>'+amount+'</strong></a>';
 }).join('');
 const stamp=references[p.id];
 const date=stamp&&p.price==='판매처에서 확인'&&priceWon(p)===stamp.won?
   '<small class="price-date">'+mainStore(p)+' '+stamp.asOf+' 기준</small>':'';
 return '<div class="shops" data-count="'+list.length+'">'+links+date+'</div>';
}
function storePicker(p){
 const keys=stores(p);
 if(keys.length<2)return '';
 const chosen=cartStore(p);
 return '<label class="estimate-store">합계에 반영할 판매처<select data-quote="'+p.id+'" aria-label="'+esc(p.id+' 합계에 반영할 판매처')+'">'+
 keys.map(k=>'<option value="'+k+'"'+(k===chosen?' selected':'')+'>'+k+' · '+sellerAmount(p,k)+'</option>').join('')+
 '</select></label>';
}
const route=p=>'?product='+encodeURIComponent(p.id);
const itemLink=(p,cls,inner)=>'<a class="'+cls+'" data-show="'+p.id+'" aria-label="'+esc(p.id+' '+p.name+' 상세 보기')+'" href="'+route(p)+'">'+inner+'</a>';
function tools(p,large){
 const yes=myLikes.includes(p.id),inCart=cart.includes(p.id);
 return '<div class="toolbar"><button class="'+(yes?'liked':'')+'" data-act="like" data-id="'+p.id+'" aria-pressed="'+yes+'" aria-label="'+p.id+' 좋아요">'+icon('heart')+'<span>'+fmt(likes[p.id])+'</span></button>'+
 '<button data-act="share" data-id="'+p.id+'" aria-label="'+p.id+' 공유하기">'+icon('share')+(large?'공유':'')+'</button>'+
 '<button data-act="bag" data-id="'+p.id+'" aria-label="'+p.id+(inCart?' 장바구니에서 빼기':' 장바구니 담기')+'" aria-pressed="'+inCart+'">'+icon(inCart?'check':'bag')+(large?inCart?'담김':'담기':'')+'</button></div>';
}
const meta=p=>'<div class="meta">'+esc(p.cat)+' <span aria-hidden="true">·</span> <span data-clicks="'+p.id+'">'+(ready?'링크 클릭 '+fmt(total(p))+'회':'링크 클릭 —')+'</span></div>';
const code=p=>'<span class="num">'+esc(p.id)+'</span>';
function price(p){
 const n=priceWon(p),ref=references[p.id];
 if(ref&&n===ref.won&&p.price==='판매처에서 확인')return '<div class="price">'+fmt(n)+'원 <small>'+ref.asOf+' 기준</small></div>';
 return '<div class="price'+(n===null?' note':'')+'">'+(n===null?esc(p.price||'판매처에서 확인'):fmt(n)+'원')+'</div>';
}
function tile(p,i){
 return '<article class="tile" data-product="'+p.id+'">'+itemLink(p,'photo',image(p,i<2)+code(p))+
 '<div class="body">'+meta(p)+itemLink(p,'name',esc(p.name))+tools(p,false)+retailers(p)+'</div></article>';
}
function big(p,detail=false){
 const art='heroArt'+(p.id==='G31'?' binder':'');
 const note=(p.detail||'').replace(/<br\s*\/?>/ig,'\n');
 return '<article class="big" data-product="'+p.id+'">'+(detail?'<div class="'+art+'">'+image(p,true)+'</div>':itemLink(p,art,image(p,true)))+
 '<div class="bigText"><div class="brow">'+code(p)+' '+esc(p.series?.split('·')[0]?.trim()||p.cat)+'</div>'+
 (detail?'<h1 class="name">'+esc(p.name)+'</h1>':itemLink(p,'name',esc(p.name)))+meta(p)+
 (note?'<p class="desc">'+esc(note)+'</p>':'')+
 tools(p,true)+retailers(p)+'</div></article>';
}
function categories(){
 const bar=$('categories'),pos=bar.scrollLeft;
 bar.innerHTML=cats.filter(k=>k==='전체'||products.some(p=>p.cat===k)).map(k=>'<button data-cat="'+k+'" aria-pressed="'+(cat===k)+'">'+k+'</button>').join('');
 bar.scrollLeft=cat==='전체'?0:pos;
}
function renderList(){
 const q=$('q').value.trim(),seller=$('seller').value,popular=$('sort').value==='pop';
 let list=WakuSearch.find(products,q,cat);
 const exact=list.length===1&&q&&WakuSearch.find(products,q,'전체').length===1&&/^(?:(?:상품|제품)\s*번호\s*)?[#\s]*(?:(?:쇼츠|shorts?|[a-z]+)[-\s]*)?\d+번?$/i.test(q);
 if(exact){if(cat!=='전체'){cat='전체';categories()}$('seller').value=''}
 else if(seller)list=list.filter(p=>stores(p).includes(seller));
 if(selected)list=list.filter(p=>p.id!==selected.id);
 list.sort((a,b)=>Number(available(b))-Number(available(a))||(popular?total(b)-total(a):0));
 $('clear').hidden=!q;
 $('heading').textContent=q?'검색 결과':cat!=='전체'?cat:selected?'다른 상품':'전체 상품';
 $('count').textContent=list.length+'개';
 const top=list.slice(0,limit);
 $('grid').innerHTML=top.map((p,i)=>(p.id==='G31'&&i===0&&!popular&&!selected)?big(p):tile(p,i)).join('');
 $('more').hidden=list.length<=limit;
 $('more').innerHTML='상품 더 보기 <span>'+top.length+' / '+list.length+'</span>';
 $('empty').hidden=!!list.length;
 if(!list.length&&loaded)$('hint').textContent=(cat!=='전체'||seller)?'판매처와 카테고리 필터를 지우고 다시 검색해 보세요.':'상품 번호나 더 짧은 단어로 검색해 보세요.';
 cartState();
}

const home=()=>location.pathname.replace(/index\.html$/,'');
function showRoute(scroll=false){
 const key=new URL(location.href).searchParams.get('product');
 selected=key?lookup(key):null;
 const focus=$('focus');
 focus.hidden=!key;
 focus.innerHTML=key?'<button class="back" data-act="back">'+icon('back')+'전체 상품 보기</button>'+(selected?big(selected,true):'<p class="empty">'+(loaded?'해당 번호의 상품을 찾을 수 없어요.':'상품을 찾고 있어요.')+'</p>'):'';
 document.title=selected?selected.id+' '+selected.name+' | 와쿠와쿠박스':'와쿠와쿠박스 | 쇼츠에서 본 상품 찾기';
 if(selected)remember(selected);
 renderList();
 if(scroll)window.scrollTo(0,0);
}
function unselect(){
 if(!$('focus').hidden){
  history.replaceState({},'',home());
  selected=null;$('focus').hidden=true;$('focus').replaceChildren();
  document.title='와쿠와쿠박스 | 쇼츠에서 본 상품 찾기';
 }
}
function resetList(){
 unselect();cat='전체';limit=20;$('q').value='';$('seller').value='';$('sort').value='new';categories();renderList();window.scrollTo(0,0)
}
function setQuery(){
 unselect();limit=20;renderList();window.scrollTo(0,0);
}
function listEntry(p,mode){
 return '<div class="entry" data-product="'+p.id+'"><div class="row">'+itemLink(p,'mini',image(p))+
 '<div><span class="meta">'+esc(p.id)+' · '+esc(p.cat)+'</span>'+itemLink(p,'name',esc(p.name))+'</div>'+
 '<button class="icon" aria-label="'+p.id+' 목록에서 빼기" data-act="remove" data-id="'+p.id+'">'+icon('x')+'</button></div>'+
 (mode==='cart'?storePicker(p):'')+retailers(p)+'</div>';
}
function panel(title,body){
 $('panelTitle').textContent=title;$('panelBody').innerHTML=body;
 if(!$('panel').open){$('panel').showModal();$('panel').scrollTop=0}
}
function openList(mode){
 dialogMode=mode;
 const isCart=mode==='cart',entries=(isCart?cart:recent).map(lookup).filter(Boolean);
 const label=isCart?'장바구니':'최근 본 상품';
 panel(label+' · '+entries.length,(isCart?estimateBox(entries):'')+'<p class="small">'+(isCart?'실제 결제 금액은 판매처에서 확인해 주세요.':'이 기기에서 열어 본 상품을 최근 24개까지 보관합니다.')+'</p>'+
 (entries.length?entries.map(p=>listEntry(p,mode)).join('')+'<button class="minor" data-act="empty">목록 비우기</button>':'<div class="empty"><b>'+(isCart?'담은 상품이 없어요.':'최근 본 상품이 없어요.')+'</b></div>'))
}
function shareCard(p){
 dialogMode='share';
 const url=new URL(route(p),new URL(home(),location.origin)).href;
 panel('상품 공유','<div class="sharetitle"><b>'+esc(p.id+' '+p.name)+'</b></div>'+
  '<p class="small" id="shareHelp">'+(navigator.share?'휴대폰 공유 메뉴에서 카카오톡을 선택하거나 아래 주소를 복사해 주세요.':'상품 주소를 복사해 카카오톡 대화방에 붙여넣어 주세요.')+'</p>'+
  '<div class="copyrow"><input id="address" aria-label="상품 주소" readonly value="'+esc(url)+'"><button id="copy" class="soft">주소 복사</button></div>'+
  (navigator.share?'<button id="native" class="confirm">카카오톡 등으로 공유</button>':''));
 $('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(url);$('copy').textContent='복사 완료';$('shareHelp').textContent='이 상품을 바로 여는 링크를 복사했어요.'}
  catch{$('address').focus();$('address').select();$('shareHelp').textContent='선택된 주소를 길게 누르거나 Ctrl+C로 복사해 주세요.'}
 };
 if($('native'))$('native').onclick=async()=>{
  try{await navigator.share({title:p.name,text:'와쿠와쿠박스 · '+p.id+' '+p.name+' (제휴 광고)',url})}
  catch(e){if(e.name!=='AbortError')$('shareHelp').textContent='공유 메뉴를 열지 못했어요. 아래 주소를 복사해 주세요.'}
 };
}
document.querySelectorAll('[data-icon]').forEach(n=>n.innerHTML=icon(n.dataset.icon));
$('clear').onclick=()=>{$('q').value='';setQuery();$('q').focus()};
$('q').oninput=setQuery;
$('finder').onsubmit=e=>{e.preventDefault();setQuery();$('q').blur()};
$('seller').onchange=setQuery;
$('sort').onchange=setQuery;
$('more').onclick=()=>{
 const n=limit;
 limit+=20;renderList();
 const a=$('grid').children[n]?.querySelector('a');if(a)a.focus({preventScroll:true});
};
$('reset').onclick=resetList;
$('historyBtn').onclick=()=>openList('recent');
$('cartBtn').onclick=()=>openList('cart');
$('top').onclick=()=>window.scrollTo(0,0);
$('close').onclick=()=>$('panel').close();
$('panel').addEventListener('change',e=>{
 const id=e.target.dataset.quote;
 if(!id||dialogMode!=='cart'||!cart.includes(id))return;
 const p=lookup(id),key=e.target.value;
 if(!p||!stores(p).includes(key))return;
 cartStores.set(id,key);saveChoices();cartState();
 const list=cart.map(lookup).filter(Boolean);
 const box=$('panelBody').querySelector('.cart-quote');
 if(box)box.outerHTML=estimateBox(list);
});
$('panel').addEventListener('click',e=>{
 if(e.target!==$('panel'))return;
 const r=e.target.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();
});
document.addEventListener('click',e=>{
 const node=e.target.closest('[data-shop],[data-show],[data-act],[data-cat]');
 if(!node)return;
 const data=node.dataset,p=lookup(data.id||data.show);
 if(data.shop){if(p)record(p,data.shop);return}
 if(data.show&&p){
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  if($('panel').open)$('panel').close();
  history.pushState({detail:true},'',route(p));showRoute(true);return;
 }
 if(data.cat){cat=data.cat;categories();setQuery();return}
 switch(data.act){
  case 'back':resetList();break;
  case 'bag':addOrRemove(p);break;
  case 'like':toggleLike(p);break;
  case 'share':shareCard(p);break;
  case 'remove':
   if(dialogMode==='cart')addOrRemove(p);
   else{recent=recent.filter(i=>i!==p.id);save('recent',recent);openList('recent')}
   break;
  case 'empty':node.textContent='모두 지울까요? 한 번 더 누르면 삭제됩니다.';node.dataset.act='confirmEmpty';break;
  case 'confirmEmpty':
   if(dialogMode==='cart'){cart=[];cartStores.clear();saveChoices();save('cart',cart);cartState()}
   else{recent=[];save('recent',recent)}
   openList(dialogMode);break;
 }
});
window.addEventListener('popstate',()=>{if($('panel').open)$('panel').close();showRoute()});
window.addEventListener('storage',()=>{
 cart=read('cart');cartStores=readChoices();recent=read('recent');myLikes=read('likes');cartState();refreshCounts(false);
 if($('panel').open&&dialogMode==='cart')openList('cart');
});
WakuSearch.prepare(products);categories();showRoute();
document.addEventListener('DOMContentLoaded',sync,{once:true});
addOns.then(()=>{WakuSearch.prepare(products);categories();showRoute()});
})();
