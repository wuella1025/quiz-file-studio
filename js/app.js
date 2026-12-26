import { renderMarkdown } from './markdown.js?v=20261226-images';
import { parseQuestionZip, saveMedia, getMedia, clearMedia, setMediaSubject, exportMedia } from './media.js';
import { readImportedBank, validateImportedBank, saveImportedBank, removeImportedBank, removeAllImportedBanks, removeSubject, hiddenBuiltins, hideBuiltins, resetLearning, storedInfo, migrateLegacy, listSubjects, activeSubject, setActiveSubject, subjectIdForBank, registerSubject, unhideBuiltin, createBackup, validateBackup, restoreBackup } from './dataManagement.js';
import { loadProgress, saveProgress, loadSession, saveSession, loadHistory, addHistory, deleteHistory, deleteQuestionRecord } from './storage.js';
import { learningStatistics } from './statistics.js?v=20261226-archive';
import { isPetHidden, setPetHidden, petSay } from './pet.js?v=20261226-pet5';
import { candidates, selectQuestions, grade, recordAnswer, finalizeDraftAnswers, sessionResult, mistakeStatus, toggleFavorite, setFavoriteNote, markCorrected } from './practice.js';

const BUILD_ID = '2026-11-01-mobile-bank-scroll-fix';
const state = { bank: null, page: 'dashboard', chapter: 'all', search: '', pageNumber: 1, revealed: new Set(), session: null, wrongChapter:'all', wrongStatus:'all', favoriteChapter:'all' };
const content = document.getElementById('content');
const sidebar = document.getElementById('sidebar');
const menuToggle = document.getElementById('menuToggle');
const backdrop = document.getElementById('backdrop');
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => Number(n).toLocaleString('zh-TW');
const safePercent = n => Math.max(0,Math.min(100,Number.isFinite(Number(n))?Number(n):0));
const title = (heading, detail='') => `<header class="page-head"><h1 class="page-title">${esc(heading)}</h1>${detail?`<p class="intro">${esc(detail)}</p>`:''}</header>`;
const ICONS={
 close:'<path d="M6 6l12 12M18 6L6 18"/>',
 star:'<path d="M12 4l2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8z"/>',
 left:'<path d="M15 5l-7 7 7 7"/>', right:'<path d="M9 5l7 7-7 7"/>',
 grid:'<circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="7" r="2.5"/><circle cx="7" cy="17" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
};
const icon=name=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
/** 一列並排的數字；有 page 的可以點進該頁。 */
const statStrip=items=>`<section class="stat-strip">${items.map(([name,value,page])=>page?`<button type="button" class="stat" data-go="${page}"><span>${esc(name)}</span><strong>${esc(value)}</strong></button>`:`<div class="stat"><span>${esc(name)}</span><strong>${esc(value)}</strong></div>`).join('')}</section>`;
/** 題號只顯示數字：舊題庫的 ch1-016 顯示為 16；資料中的 id 不變。 */
const qNo = q => esc(String(q.originalId).replace(/^ch\d+-0*(\d+)$/i,'$1'));
/** 章節圖示：有章號就用章號，否則用順序。 */
const chapterNo = (ch,i) => ch.title.match(/^第 (\d+) 章$/)?.[1] ?? String(i+1);
/** 純文字位置（如紀錄清單）以圖片的替代文字代替圖片語法。 */
const plainText = s => String(s??'').replace(/!\[([^\]\n]*)\]\(images\/[^)\s]+\)/g,'〔$1〕');
const hasAnswer = a => !!a && a.value!==undefined && a.value!==null && String(a.value).trim()!=='' && !(Array.isArray(a.value)&&!a.value.length);
const answeredIn = session => session.ids.filter(id=>hasAnswer(session.answers[id])).length;
const pageTitles = { dashboard:'首頁', bank:'題庫瀏覽', practice:'題庫練習', wrong:'錯題本', favorites:'收藏題目', stats:'學習統計', settings:'題庫設定' };
function toggleMenu(open) { sidebar.classList.toggle('open',open); backdrop.hidden = !open; menuToggle.setAttribute('aria-expanded', String(open)); }
menuToggle.addEventListener('click',()=>toggleMenu(!sidebar.classList.contains('open')));
backdrop.addEventListener('click',()=>toggleMenu(false));
/** 專注答題模式：作答中收起導覽，離開或結算後恢復。 */
let focusPractice = false;
function syncFocusLayout(){
  document.body.classList.toggle('focus-practice',focusPractice);
  if(focusPractice) toggleMenu(false);
  updatePet();
}
/** 依目前科目的紀錄決定小人物要說的話；答題中不出現，所以不更新。 */
function updatePet(){
 if(!state.bank||focusPractice)return;
 const st=learningStatistics(state.bank,loadProgress(state.bank.subjectId),loadHistory(state.bank.subjectId));
 if(state.page==='practice'&&state.session?.finished){
  const r=sessionResult(state.session),scored=st.sessions.filter(x=>x.answered>0),before=scored.at(-2);
  const gain=before?Math.round(r.accuracy-before.accuracy):0;
  // petSay(台詞, 維持的姿勢, 先播一次的動作)：台詞、表情與動作要一致。
  if(!r.answered)return petSay('這回沒有作答，準備好再來。','is-worry');
  if(!r.wrong)return petSay(`答的 ${r.answered} 題全對，太厲害了！`,'is-smile','is-cheer');
  if(gain>0)return petSay(`比上次高 ${gain}%，進步了！`,'is-smile','is-cheer');
  if(gain<0)return petSay(`比上次低 ${-gain}%……先看看錯在哪。`,'is-worry');
  if(r.accuracy<60)return petSay(`錯了 ${r.wrong} 題，有點難……先從錯題本開始。`,'is-worry');
  return petSay(`答對 ${r.correct} 題，做得不錯！`,'is-smile');
 }
 if(state.page==='wrong')return st.pending?petSay('我也在看這幾題，一次弄懂一題就好。','is-read'):petSay('目前沒有待複習的錯題。','is-smile');
 // 「幾天沒見」看所有科目最近一次結算，不只目前這一科。
 const times=listSubjects().flatMap(x=>loadHistory(x.id)).map(h=>Date.parse(h?.finishedAt)).filter(Number.isFinite);
 const last=times.length?Math.floor((Date.now()-Math.max(...times))/86400000):0;
 if(last>=3)return petSay(`${last} 天沒見，你來了！先練 5 題吧。`,'is-wave');
 if(state.session&&!state.session.finished)return petSay(`上次停在第 ${state.session.index+1} 題，從這裡接著做。`,'is-point');
 if(!st.practiced)return petSay('嗨，先練 5 題看看吧！','is-wave');
 if(!st.remaining)return st.pending?petSay(`整科都練過了，剩這 ${st.pending} 題錯題。`,'is-point'):petSay('整科都練完了，辛苦了！','is-smile');
 if(st.pending>=10)return petSay(`有 ${st.pending} 題錯題在等你，去看看吧。`,'is-point');
 petSay(`已經練了 ${fmt(st.practiced)} 題，還剩 ${fmt(st.remaining)} 題。`,'is-smile');
}

document.addEventListener('keydown',e=>{ if(e.key==='Escape') toggleMenu(false); });
/** 頁面導覽：切換主內容並在手機上關閉側欄。 */
function navigate(page,{push=true}={}) {
  if (!pageTitles[page]) return;
  // 寫入瀏覽器歷程，讓手機「上一頁」回到前一個畫面而不是離開網站。
  if(push&&page!==state.page)history.pushState({page},'');
  if(page!=='bank')stopBankScroll();
  state.page = page;
  // 每次進入練習時依據是否有進行中的練習重新計算，避免離開再返回後側欄出現。
  if(page==='dashboard') focusPractice=false;
  else if(page==='practice') {
    if(state.session?.finished){
      // 僅在重新進入練習時清除已結算的暫存練習，已寫入歷史的成績不變。
      state.session=null; saveSession(state.bank.subjectId,null);
    }
    focusPractice=!!state.session;
  }
  syncFocusLayout();
  document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
  menuToggle.classList.toggle('active',['bank','favorites','settings'].includes(page));
  toggleMenu(false);
  render();
  window.scrollTo(0,0);
}
history.scrollRestoration='manual';
history.replaceState({page:'dashboard'},'');
window.addEventListener('popstate',e=>{
  if(!state.bank||!e.state?.page)return;
  document.activeElement?.blur?.(); // 先儲存正在輸入的備註
  navigate(e.state.page,{push:false});
});
document.querySelectorAll('.nav,.tabbar').forEach(el=>el.addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b)navigate(b.dataset.page);}));
content.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)navigate(b.dataset.go);});

const displayTime = value => { const d=new Date(value); return Number.isNaN(d.getTime())?'日期不明':d.toLocaleString('zh-TW'); };
const displayPct = value => `${Number(value).toFixed(1)}%`;
function svgLine(sessions){
 if(!sessions.length)return '<p class="empty">完成一次練習後，這裡會顯示成績變化。</p>';
 // 依畫面寬度繪製，手機上文字不會縮得太小。
 const w=Math.max(280,Math.min(960,(content.clientWidth-72)*(window.innerWidth>1000?.62:1))),h=220,left=42,right=14,top=14,bottom=30,iw=w-left-right,ih=h-top-bottom;
 const pts=sessions.map((x,i)=>({x:left+(sessions.length===1?iw/2:i*iw/(sessions.length-1)),y:top+ih-(x.accuracy/100)*ih,s:x}));
 const lines=[0,50,100].map(t=>{const y=top+ih-t/100*ih;return `<line class="chart-grid" x1="${left}" y1="${y}" x2="${w-right}" y2="${y}"/><text x="${left-8}" y="${y+4}" text-anchor="end">${t}%</text>`;}).join('');
 return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="歷次練習成績折線圖，依完成時間由早到晚" class="trend-chart">${lines}<polyline class="chart-line" points="${pts.map(p=>`${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}"/>${pts.map((p,i)=>`<circle class="chart-dot" cx="${p.x}" cy="${p.y}" r="4.5"><title>第 ${i+1} 次：${displayPct(p.s.accuracy)}，${esc(displayTime(p.s.finishedAt))}</title></circle>`).join('')}${sessions.length>1?`<text x="${left}" y="${h-8}">第 1 次</text><text x="${w-right}" y="${h-8}" text-anchor="end">第 ${sessions.length} 次</text>`:''}</svg>`;
}
/** 章節清單：進度與正確率放在同一列。 */
function chapterRows(sections,actions=false){
 return `<div class="panel rows">${sections.map((ch,i)=>`<div class="chapter-row"><span class="chapter-no">${esc(chapterNo(ch,i))}</span><div class="chapter-detail"><h3>${esc(ch.title)}</h3><div class="progress-track"><div class="progress-bar" style="width:${safePercent(ch.progress)}%"></div></div><p>已練 ${fmt(ch.practiced)} / ${fmt(ch.total)} 題${ch.attempts?`，正確率 ${displayPct(ch.accuracy)}`:''}</p></div>${actions?`<div class="row-actions"><button class="btn btn-quiet" data-browse-chapter="${esc(ch.id)}">看題目</button><button class="btn btn-secondary" data-practice-chapter="${esc(ch.id)}">練習</button></div>`:''}</div>`).join('')}</div>`;
}
const MODE_NAMES={all:'全部',chapter:'章節',random:'隨機',unpracticed:'新題',wrong:'錯題',favorites:'收藏'};
function sessionRow(h,manage=false){
 return `<div class="session-row"><strong class="session-score">${h.answered?`${Math.round(h.accuracy)}%`:'—'}</strong><div class="session-info"><span>${esc(MODE_NAMES[h.mode]||'練習')}，${h.answered?`答對 ${fmt(h.correct)} / ${fmt(h.answered)} 題`:'未作答'}</span><small>${esc(displayTime(h.finishedAt))}</small></div>${manage?`<div class="row-actions"><button class="btn btn-secondary" data-history-review="${esc(h.finishedAt)}" ${h.ids&&h.answers?'':'disabled title="舊版紀錄沒有逐題資料"'}>檢視</button><button class="btn btn-quiet danger-text" data-history-delete="${esc(h.finishedAt)}">刪除</button></div>`:''}</div>`;
}
function statsPage(){
 const st=learningStatistics(state.bank,loadProgress(state.bank.subjectId),loadHistory(state.bank.subjectId));
 const score=v=>v===null?'—':displayPct(v);
 content.innerHTML=title('學習統計')+
 statStrip([['整體正確率',st.attempts?displayPct(st.accuracy):'—'],['平均成績',score(st.averageSession)],['最高成績',score(st.bestSession)]])+
 statStrip([['累積作答',`${fmt(st.attempts)} 次`],['累積答對',`${fmt(st.correct)} 次`],['完成練習',`${fmt(st.sessions.length)} 次`]])+
 `<div class="stats-grid"><section><h2 class="section-title">成績變化</h2><div class="panel">${svgLine(st.sessions.filter(x=>x.answered>0))}</div></section><section><h2 class="section-title">練習比例</h2><div class="panel donut-layout"><div class="donut" style="--percent:${safePercent(st.total?100*st.practiced/st.total:0)}"><strong>${displayPct(st.total?100*st.practiced/st.total:0)}</strong></div><div><p>已練習 <b>${fmt(st.practiced)}</b> 題</p><p>未練習 <b>${fmt(st.remaining)}</b> 題</p></div></div></section></div>`+
 `<h2 class="section-title">各章節</h2>${chapterRows(st.sections)}`+
 `<h2 class="section-title">錯題改善</h2>`+statStrip([['曾答錯',`${fmt(st.mistakeQuestions)} 題`],['待複習',`${fmt(st.pending)} 題`],['其中已訂正',`${fmt(st.corrected)} 題`],['已掌握',`${fmt(st.mastered)} 題`]])+
 `<h2 class="section-title">練習紀錄</h2><div class="panel rows">${st.sessions.length?[...st.sessions].reverse().map(h=>sessionRow(h,true)).join(''):'<p class="empty">還沒有練習紀錄。</p>'}</div>`;
 content.querySelectorAll('[data-history-delete]').forEach(btn=>btn.onclick=()=>{if(!confirm('確定刪除這一次練習的成績歷史？逐題累積作答紀錄不會隨之刪除；若要刪除單題紀錄，請到設定頁操作。'))return;deleteHistory(state.bank.subjectId,btn.dataset.historyDelete);statsPage();});
 content.querySelectorAll('[data-history-review]').forEach(btn=>btn.onclick=()=>{const h=loadHistory(state.bank.subjectId).find(x=>x.finishedAt===btn.dataset.historyReview);if(!h||!h.ids||!h.answers)return;state.historyReview=h;history.pushState({page:'stats'},'');content.innerHTML=`<button class="btn btn-quiet back-link" id="backStats">${icon('left')}返回統計</button>`+title('這次答錯的題目',displayTime(h.finishedAt))+`<section class="question-list">${reviewDetails(h)}</section>`;document.getElementById('backStats').onclick=()=>history.back();window.scrollTo(0,0);});

}
/** 學習儀表板：僅使用當前 subjectId 的進度與統計資料。 */
function dashboard(){
 const progress=loadProgress(state.bank.subjectId);
 const st=learningStatistics(state.bank,progress,loadHistory(state.bank.subjectId));
 const session=state.session&&!state.session.finished?state.session:null;
 const quick=Math.min(20,candidates(state.bank,progress,'unpracticed').length);
 const lead=session
  ?`<h2>上次練到第 ${session.index+1} 題</h2><p>這次共 ${session.ids.length} 題，已答 ${answeredIn(session)} 題。</p><div class="lead-actions"><button class="btn" id="continuePractice">繼續練習</button><button class="btn btn-quiet" id="discardPractice">放棄，重新選題</button></div>`
  :`<h2>${st.practiced?(quick?`還有 ${fmt(st.remaining)} 題沒練過`:'全部題目都練過了'):'還沒開始練習'}</h2><p>${quick?`先練 ${quick} 題新的，或自己選範圍和題數。`:'可以複習錯題，或隨機再練一次。'}</p><div class="lead-actions">${quick?`<button class="btn" id="quickStart">練 ${quick} 題新的</button>`:''}<button class="btn ${quick?'btn-quiet':''}" data-go="practice">自己選題</button></div>`;
 content.innerHTML=`<div class="home-title">${title(state.bank.subjectName)}</div>`+
 `<section class="lead"><div class="lead-main">${lead}</div><div class="lead-progress"><p class="lead-count"><strong>${fmt(st.practiced)}</strong> / ${fmt(st.total)} 題</p><div class="progress-track"><div class="progress-bar" style="width:${safePercent(st.total?100*st.practiced/st.total:0)}%"></div></div><p>整科練習進度</p></div></section>`+
 statStrip([['正確率',st.attempts?displayPct(st.accuracy):'—','stats'],['待複習錯題',`${fmt(st.pending)} 題`,'wrong'],['收藏',`${fmt(st.favorites)} 題`,'favorites']])+
 `<h2 class="section-title">章節</h2>${chapterRows(st.sections,true)}`+
 (st.sessions.length?`<div class="section-header"><h2 class="section-title">最近練習</h2><button class="btn btn-quiet" data-go="stats">全部紀錄</button></div><div class="panel rows">${[...st.sessions].reverse().slice(0,3).map(h=>sessionRow(h)).join('')}</div>`:'');
 const on=(id,fn)=>{const el=document.getElementById(id);if(el)el.onclick=fn;};
 on('continuePractice',()=>navigate('practice'));
 on('discardPractice',()=>{if(!confirm('確定放棄這次還沒結算的練習嗎？'))return;state.session=null;saveSession(state.bank.subjectId,null);navigate('practice');});
 on('quickStart',()=>beginSelection(selectQuestions(state.bank,progress,{mode:'unpracticed',count:quick}),'unpracticed'));
 content.querySelectorAll('[data-browse-chapter]').forEach(b=>b.onclick=()=>{state.chapter=b.dataset.browseChapter;state.pageNumber=1;navigate('bank')});
 content.querySelectorAll('[data-practice-chapter]').forEach(b=>b.onclick=()=>beginSelection(candidates(state.bank,progress,'chapter',b.dataset.practiceChapter),'chapter'));
}
function filteredQuestions(){return state.bank.questions.filter(q=>(state.chapter==='all'||q.chapterId===state.chapter)&&(!state.search||`${q.text} ${q.originalId} ${q.chapterTitle} ${q.options.map(p=>p.join(' ')).join(' ')}`.toLowerCase().includes(state.search.toLowerCase())));}
// 題庫瀏覽使用分批追加的無限捲動，避免一次建立數百個題目造成手機卡頓。
const BANK_BATCH_SIZE = 20;
let bankScrollObserver = null;
let bankScrollCleanup = null;
function stopBankScroll(){
 if(bankScrollObserver){bankScrollObserver.disconnect();bankScrollObserver=null;}
 if(bankScrollCleanup){bankScrollCleanup();bankScrollCleanup=null;}
}
function bankQuestionHTML(q){
 return `<article class="panel question-card" data-bank-question="${esc(q.id)}"><div class="question-head"><span class="source">${esc(q.chapterTitle)} 第 ${qNo(q)} 題</span><span class="muted">${q.type==='single'?'單選題':q.type==='multiple'?'多選題':q.type==='text'?'填答題':q.type==='boolean'?'是非題':q.type==='essay'?'問答題':'尚未支援'}</span></div><div class="question-text">${renderQuestionBody(q)}</div><div class="option-list">${q.options.map(([key,value])=>`<div class="option"><b>${esc(key)}</b>${renderOptionValue(value)}</div>`).join('')}</div><div class="question-foot"><button type="button" class="btn btn-secondary" data-reveal="${esc(q.id)}" aria-expanded="${state.revealed.has(q.id)}">${state.revealed.has(q.id)?'收起答案':'查看答案與解析'}</button></div>${state.revealed.has(q.id)?bankAnswerHTML(q):''}</article>`;
}
function bankAnswerHTML(q){
 return `<div class="answer-panel"><div><b>正確答案：</b>${esc(Array.isArray(q.answer)?q.answer.join('、'):q.answer)}</div><div><b>解析：</b>${renderMarkdown(q.explanation||'這題沒有解析')}</div></div>`;
}
function bankPage(){
 content.innerHTML=title('題庫瀏覽','只看題目和答案，不會留下作答紀錄。')+
 `<div class="toolbar"><input id="searchInput" class="field search" type="search" placeholder="搜尋題目、選項或題號…" aria-label="搜尋題目" value="${esc(state.search)}"><select class="field" id="chapterFilter" aria-label="篩選章節"><option value="all">所有章節</option>${state.bank.chapters.map(ch=>`<option value="${esc(ch.id)}" ${state.chapter===ch.id?'selected':''}>${esc(ch.title)}（${ch.count} 題）</option>`).join('')}</select></div>`+
 `<p class="muted list-count" id="bankMatchCount"></p>`+
 `<section class="question-list" id="bankQuestionList"></section>`+
 `<div class="bank-scroll-status muted" id="bankScrollStatus" role="status" aria-live="polite"></div><div id="bankScrollSentinel" aria-hidden="true"></div>`;
 // 搜尋時只更新下方清單，不重建輸入框，注音等輸入法才能正常組字。
 const input=document.getElementById('searchInput');
 const applySearch=()=>{if(state.search===input.value)return;state.search=input.value;state.revealed.clear();renderBankList();};
 input.addEventListener('input',e=>{if(!e.isComposing)applySearch();});
 input.addEventListener('compositionend',applySearch);
 document.getElementById('chapterFilter').onchange=e=>{state.chapter=e.target.value;state.revealed.clear();renderBankList();};
 renderBankList();
}
function renderBankList(){
 stopBankScroll();
 const all=filteredQuestions();
 let visible=0;
 const list=document.getElementById('bankQuestionList');
 document.getElementById('bankMatchCount').textContent=`共 ${fmt(all.length)} 題`;
 list.innerHTML=all.length?'':'<p class="panel empty">找不到符合的題目，換個關鍵字試試。</p>';
 const status=document.getElementById('bankScrollStatus');
 const sentinel=document.getElementById('bankScrollSentinel');
 // 只附加下一批 DOM，避免重繪整頁而失去捲動位置及已展開的詳解。
 function appendBatch(){
   if(visible>=all.length)return;
   const end=Math.min(visible+BANK_BATCH_SIZE,all.length);
   list.insertAdjacentHTML('beforeend',all.slice(visible,end).map(bankQuestionHTML).join(''));
   visible=end;
   status.textContent=visible<all.length?`已顯示 ${fmt(visible)} / ${fmt(all.length)} 題，向下滑動載入更多。`:`已顯示全部 ${fmt(all.length)} 題。`;
   if(visible===all.length)stopBankScroll();
 }
 appendBatch();
 if(all.length>BANK_BATCH_SIZE){
   if('IntersectionObserver' in window){
     bankScrollObserver=new IntersectionObserver(entries=>{
       if(entries.some(entry=>entry.isIntersecting)&&state.page==='bank')appendBatch();
     },{rootMargin:'500px 0px'});
     bankScrollObserver.observe(sentinel);
   }
 }
 // 手機瀏覽器或嵌入式 WebView 的 IntersectionObserver 有時不會觸發：
 // 以頁面捲動與視窗尺寸變動做第二層偵測，仍維持每次 20 題分批載入。
 // 注意：監聽器隨頁面切換清除，避免累積重複的事件處理器。
 const loadOnApproach=()=>{
   if(state.page!=='bank'||!sentinel.isConnected)return;
   const threshold=window.innerHeight+650;
   let rounds=0;
   while(visible<all.length && sentinel.getBoundingClientRect().top<=threshold && rounds++<3){appendBatch();}
 };
 window.addEventListener('scroll',loadOnApproach,{passive:true});
 window.addEventListener('resize',loadOnApproach,{passive:true});
 bankScrollCleanup=()=>{window.removeEventListener('scroll',loadOnApproach);window.removeEventListener('resize',loadOnApproach);};
 // 首批題目不足一個畫面時，直接補滿，不要求使用者先捲動。
 loadOnApproach();
 // 使用事件委派，只更新當前卡片的詳解，不重新建立整份清單。
 list.onclick=e=>{
   const btn=e.target.closest('[data-reveal]');if(!btn)return;
   const id=btn.dataset.reveal;
   const q=all.find(item=>item.id===id);if(!q)return;
   const card=btn.closest('[data-bank-question]');
   if(state.revealed.has(id)){
     state.revealed.delete(id);card.querySelector('.answer-panel')?.remove();
     btn.textContent='查看答案與解析';btn.setAttribute('aria-expanded','false');
   }else{
     state.revealed.add(id);card.insertAdjacentHTML('beforeend',bankAnswerHTML(q));
     btn.textContent='收起答案';btn.setAttribute('aria-expanded','true');
   }
 };
}
// 一般選項顯示為普通文字；僅當內容本身含 Markdown／程式碼語法時才啟用結構化渲染。
function renderOptionValue(value){
 const text=String(value??'');
 if(!/(?:```|!\[[^\]\n]*\]\(images\/|`[^`]+`|\*\*[^*]+\*\*|^\s*#{1,6}\s|^\s*[-*+]\s|\n)/m.test(text))return `<span class="option-plain">${esc(text)}</span>`;
 return renderMarkdown(text);
}
function renderQuestionBody(q){
 const blocks=q?.contentBlocks?.length?q.contentBlocks:[{type:'text',value:q.text}];
 return blocks.map(block=>{
  if(block.type==='text'||block.type==='markdown')return renderMarkdown(block.value);
  if(block.type==='code')return `<div class="mixed-code"><div class="mixed-code-label">${esc(block.language||'程式碼')}</div><pre><code>${esc(block.value)}</code></pre></div>`;
  if(block.type==='image')return ''; 
  return '';
 }).join('');
}
function questionMedia(q){return '';}
// Render question-only crops from locally imported ZIP. Never use full answer-bearing pages before confirmation.
async function hydrateQuestionMedia(){
 const bank=state.bank;if(!bank)return;
 for(const node of content.querySelectorAll('[data-private-block-image]:not([data-ready])')){
  node.dataset.ready='1';const path=node.dataset.privateBlockImage;
  try{const blob=await getMedia(path);node.replaceChildren();if(!blob){node.textContent='題目圖片缺失，請重新匯入包含圖片的私人 ZIP。';continue;}
   const url=URL.createObjectURL(blob);const img=document.createElement('img');img.src=url;img.className='question-source-image';img.alt='題目附圖';img.onload=()=>URL.revokeObjectURL(url);img.onerror=()=>URL.revokeObjectURL(url);node.append(img);
  }catch(e){node.textContent='題目圖片載入失敗。'}
 }
 for(const node of content.querySelectorAll('[data-private-question]:not([data-ready])')){
  node.dataset.ready='1';const q=bank.questionMap.get(node.dataset.privateQuestion);if(!q)continue;
  node.textContent='';
  for(const path of q.questionImages||[]){
   try{const blob=await getMedia(path);if(!blob){const t=document.createElement('p');t.textContent='題目附圖缺失，請重新匯入含題目圖片的私人 ZIP。';node.append(t);continue;}
    const img=document.createElement('img');const url=URL.createObjectURL(blob);img.src=url;img.className='question-source-image';img.alt='原教材題目與選項原貌（無答案）';img.onload=()=>URL.revokeObjectURL(url);img.onerror=()=>URL.revokeObjectURL(url);node.append(img);
   }catch(e){const t=document.createElement('p');t.textContent='題目圖片載入失敗：'+e.message;node.append(t);}
  }
 }
}
const imageObserver=new MutationObserver(()=>{void hydrateQuestionMedia()});
imageObserver.observe(content,{childList:true,subtree:true});
function referenceButton(q,visible=false){return '';}
function wireReferenceImages(root=content){
 root.querySelectorAll('[data-source-page]').forEach(btn=>btn.onclick=async()=>{
  const q=state.bank.questionMap.get(btn.dataset.sourcePage),box=root.querySelector('[data-source-output="'+CSS.escape(btn.dataset.sourcePage)+'"]');
  if(!q||!box)return;
  box.replaceChildren();
  for(const path of q.referenceImages||[]){const blob=await getMedia(path);if(!blob){const p=document.createElement('p');p.textContent='找不到圖片：'+path+'。請重新匯入包含圖片的 ZIP。';box.append(p);continue;}
   const url=URL.createObjectURL(blob);const img=document.createElement('img');img.src=url;img.alt='原始教材參照頁（包含答案）';img.className='reference-page';img.onload=()=>URL.revokeObjectURL(url);img.onerror=()=>URL.revokeObjectURL(url);box.append(img);
  }
 });
}
async function importQuizFile(input){
 const file=input.files?.[0];if(!file)throw new Error('請先選擇 JSON 或 ZIP 題庫。');
 if(/\.zip$/i.test(file.name)){
  const {raw,pages}=await parseQuestionZip(file);const bank=validateImportedBank(JSON.stringify(raw)).bank;
  setMediaSubject(bank.subjectId);await saveMedia(pages);saveImportedBank(raw);setArchived(bank.subjectId,false);return bank;
 }
 const text=await readJsonFile(input);const {raw,bank}=validateImportedBank(text);setMediaSubject(bank.subjectId);await clearMedia();saveImportedBank(raw);setArchived(bank.subjectId,false);return bank;
}
function downloadJson(name,data){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function readJsonFile(input,maxMb=5){
 const file=input.files?.[0];if(!file)return null;
 if(file.size>maxMb*1024*1024)throw new Error(`檔案超過 ${maxMb} MB，請確認是否為題庫或備份 JSON。`);
 // File.text() 在部分舊版行動 Safari 不可用；以 FileReader 作備援。
 if(typeof file.text==='function')return await file.text();
 return await new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result||''));
  reader.onerror=()=>reject(new Error('讀取檔案失敗，請確認平板允許存取該檔案。'));
  reader.readAsText(file,'UTF-8');
 });
}
async function switchBank(){
 ensureUsableSubject();
 const imported=readImportedBank();
 state.bank=imported?.bank || null;
 if(!state.bank){showFirstImport();return;}
 setMediaSubject(state.bank.subjectId);state.session=loadSession(state.bank.subjectId);
 if(state.session&&(!Array.isArray(state.session.ids)||!state.session.answers||state.session.ids.some(id=>!state.bank.questionMap.has(id)))){
  state.session=null;saveSession(state.bank.subjectId,null);
 }
 state.chapter='all';state.wrongChapter='all';state.favoriteChapter='all';state.search='';state.pageNumber=1;state.revealed=new Set();
 if(state.bank) render(); else showFirstImport();
}
/** 設定頁：科目切換、匯入、備份、資料移除與重設。 */
function settingsPage(){
 const b=state.bank,info=storedInfo(b);
 content.innerHTML=title('題庫設定')+
 `<p id="settingsMessage" role="status" aria-live="polite"></p>`+
 archiveCard()+
 `<section class="panel settings-group"><h2>目前題庫</h2><table class="info-table"><tbody>${[['科目',esc(b.subjectName)],['來源',BUILTIN_BANKS.some(([id])=>id===b.subjectId)?'網站內建':'自行匯入'],['章節',`${b.chapters.length} 章`],['題數',`${b.questions.length} 題`],['有紀錄的題目',`${info.activeRecords} 題`],['題庫已移除但仍保留的紀錄',`${info.orphanRecords} 題`]].map(([k,v])=>`<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}</tbody></table></section>`+
 `<section class="panel settings-group pet-setting"><h2>小人物</h2><label class="inline-check"><input type="checkbox" id="petToggle" ${isPetHidden()?'':'checked'}> 在左側選單下方顯示</label></section>`+
 `<section class="panel settings-group" id="bankManagement"><h2>匯入題庫</h2><p class="muted">選擇 JSON 或 ZIP 題庫。同一科會更新題目，新的科目會另外加入。作答紀錄都會保留，但更新的那一科若有未完成的練習會結束。</p><label class="input-label" for="bankUpload">題庫檔案<input class="field" type="file" id="bankUpload" accept=".json,.zip,application/json,application/zip"></label><button class="btn" id="bankImport" type="button">匯入題庫</button><p class="small-note" id="bankImportMessage" role="status" aria-live="polite"></p></section>`+
 `<section class="panel settings-group"><h2>備份學習紀錄</h2><p class="muted">作答紀錄只存在這個瀏覽器。換裝置或清除瀏覽器資料前，請先下載備份。備份包含所有科目的作答、錯題、收藏、備註、成績與未完成的練習。</p><button class="btn" id="downloadBackup" type="button">下載備份</button><label for="backupUpload" class="input-label">從備份檔還原<input class="field" type="file" id="backupUpload" accept=".json,application/json"></label><button class="btn btn-secondary" id="restoreBackupButton" type="button">還原備份</button><p id="backupMessage" class="small-note" role="status" aria-live="polite">還原會取代這台裝置上同科目的紀錄。</p></section>`+
 `<section class="panel settings-group"><h2>匯出這科題庫</h2><p class="muted">「${esc(b.subjectName)}」共 ${b.chapters.length} 章、${b.questions.length} 題。下載的檔案包含題目、答案與解析，不包含作答紀錄和 ZIP 附件圖片。</p><button class="btn btn-secondary" id="exportQuestionBank" type="button">下載題庫 JSON</button><p id="exportQuestionBankMessage" class="small-note" role="status" aria-live="polite"></p></section>`+
 `<section class="panel settings-group"><h2>重設學習紀錄</h2><p class="muted">清除「${esc(b.subjectName)}」的作答、錯題、收藏、備註、成績與未完成的練習，題庫會保留。目前有 ${info.activeRecords} 題有紀錄。</p><button class="btn btn-danger" id="resetProgress">重設學習紀錄</button></section>`+
 `<details class="panel settings-danger"><summary>刪除單題紀錄或題庫</summary><section class="settings-group"><h3>刪除單題紀錄</h3><p class="muted">刪除某一題的作答、錯題、收藏與備註。已結算的成績不會重新計算。</p><label class="input-label">搜尋題目<input id="recordSearch" class="field" placeholder="輸入題目中的文字"></label><div id="recordMatches"></div></section><section class="settings-group"><h3>刪除題庫</h3><p class="muted">學習紀錄會保留。內建題庫刪除後不會自動回來，要重新匯入。如果只是暫時不用，建議改用封存。</p><label for="deleteBankScope" class="input-label">範圍<select id="deleteBankScope" class="field"><option value="selected">只刪除一科</option><option value="all">刪除全部題庫</option></select></label><label for="deleteBankId" class="input-label">科目<select id="deleteBankId" class="field">${[...subjectsNewestFirst(),...archivedSubjects()].map(x=>`<option value="${esc(x.id)}" ${x.id===b.subjectId?'selected':''}>${esc(x.name)}${isArchived(x.id)?'（已封存）':''}</option>`).join('')}</select></label><button class="btn btn-danger" id="removeBank" type="button">刪除所選題庫</button></section></details>`;
 // 匯入及還原都可能重新繪製設定頁；每次顯示訊息前重新取得 DOM，避免寫入已卸載的節點。
 const message=(t,error=false,target='settingsMessage')=>{
  const el=document.getElementById(target)||document.getElementById('settingsMessage');
  if(!el)return;
  el.textContent=t;el.className=error?'error':'notice';
 };
 document.getElementById('petToggle').onchange=e=>setPetHidden(!e.target.checked);
 content.querySelectorAll('[data-archive]').forEach(btn=>btn.onclick=async()=>{
  const id=btn.dataset.archive,name=listSubjects().find(x=>x.id===id)?.name||id,toArchive=btn.dataset.to==='1';
  if(toArchive&&subjectsNewestFirst().length<=1){message('至少要保留一個使用中的科目。',true,'archiveMessage');return;}
  setArchived(id,toArchive);await switchBank();
  message(toArchive?`已封存「${name}」，題庫與學習紀錄都保留。`:`已將「${name}」移回使用中。`,false,'archiveMessage');
 });
 document.getElementById('downloadBackup').onclick=()=>{
  try{downloadJson(`題檔即練-學習紀錄備份-${new Date().toLocaleDateString('sv-SE')}.json`,createFullBackup());message('已下載備份，請妥善保存這個檔案。',false,'backupMessage');}
  catch(e){message(`備份失敗：${e.message}`,true,'backupMessage');}
 };
 document.getElementById('restoreBackupButton').onclick=async()=>{
  try{
   const text=await readJsonFile(document.getElementById('backupUpload'),30);
   if(text===null){message('請先選擇備份檔。',true,'backupMessage');return;}
   const items=parseFullBackup(text);
   if(!confirm(`將還原 ${items.subjects.length} 個科目的學習紀錄，並取代這台裝置上這些科目的現有紀錄。確定嗎？`))return;
   restoreFullBackup(items);await switchBank();
   message(`已還原 ${items.subjects.length} 個科目的學習紀錄。`,false,'backupMessage');
  }catch(e){message(`還原失敗：${e.message}`,true,'backupMessage');}
 };
 const recordSearch=document.getElementById('recordSearch'),recordMatches=document.getElementById('recordMatches');
 const renderMatches=()=>{const progress=loadProgress(b.subjectId);const query=recordSearch.value.trim().toLowerCase();const matched=b.questions.filter(q=>progress[q.id]&&((Number(progress[q.id].attempts)||0)>0||progress[q.id].favorite||progress[q.id].note||progress[q.id].wrong)&&(!query||q.id.toLowerCase().includes(query)||q.text.toLowerCase().includes(query))).slice(0,30);recordMatches.innerHTML=matched.length?matched.map(q=>`<div class="record-delete-row"><span><b>${esc(q.chapterTitle)} 第 ${qNo(q)} 題</b> — ${esc(plainText(q.text))}</span><button class="btn btn-danger" data-delete-record="${esc(q.id)}">刪除本題紀錄</button></div>`).join(''):'<div class="empty">沒有符合的學習紀錄。</div>';recordMatches.querySelectorAll('[data-delete-record]').forEach(btn=>btn.onclick=()=>{if(!confirm('確定刪除這一題的全部個人紀錄（包含錯題、收藏和備註）？'))return;deleteQuestionRecord(b.subjectId,btn.dataset.deleteRecord);renderMatches();});};
 recordSearch.oninput=renderMatches;renderMatches();
 // 平板/iPad：明確顯示選檔、讀取、驗證、儲存結果；避免匯入後重畫頁面造成使用者誤以為按鈕無效。
 const bankUpload=document.getElementById('bankUpload'),bankImport=document.getElementById('bankImport');
 bankUpload.addEventListener('change',()=>{
  const f=bankUpload.files?.[0];
  message(f?`已選擇：${f.name}（${Math.ceil(f.size/1024)} KB），可以開始匯入。`:'尚未選擇題庫檔案。',false,'bankImportMessage');
 });
 bankImport.onclick=async()=>{
  const fileInput=document.getElementById('bankUpload');
  if(!fileInput.files?.[0]){message('請先選擇 JSON 或 ZIP 題庫檔案。',true,'bankImportMessage');return;}
  if(!confirm('確認匯入題庫？相同科目識別碼會更新題庫，不同識別碼會新增科目；原有學習紀錄仍保留。'))return;
  bankImport.disabled=true;
  bankImport.textContent='正在驗證及匯入…';
  message('正在讀取並檢查題庫，請勿重複點擊。',false,'bankImportMessage');
  try{
   const bank=await importQuizFile(fileInput);
   saveSession(bank.subjectId,null); // 只結束被更新那一科的練習
   await switchBank();
   // switchBank 會重新建立設定頁及按鈕，重新尋找狀態節點。
   message(`已成功匯入「${bank.subjectName}」，共 ${bank.questions.length} 題。原學習紀錄保留。`,false,'bankImportMessage');
  }catch(e){
   message(`匯入失敗：${e?.message||String(e)}`,true,'bankImportMessage');
  }finally{
   // 舊頁面若已重新繪製，這個按鈕已不在 DOM 中。
   if(bankImport.isConnected){bankImport.disabled=false;bankImport.textContent='匯入題庫';}
  }
 };
 const deleteScope=document.getElementById('deleteBankScope'),deleteId=document.getElementById('deleteBankId'),deleteButton=document.getElementById('removeBank');
 deleteScope.onchange=()=>{deleteId.disabled=deleteScope.value==='all';deleteButton.textContent=deleteScope.value==='all'?'刪除全部題庫':'刪除所選題庫';};
 deleteButton.onclick=async()=>{
  const all=deleteScope.value==='all';const selected=listSubjects().find(x=>x.id===deleteId.value);
  if(!all&&!selected){message('請先選擇有效的科目。',true);return;}
  const names=all?listSubjects().map(x=>x.name).join('、'):selected.name;
  const code=all?'刪除全部題庫':'刪除題庫';
  if(!confirm(`確定${all?'刪除全部本機題庫':'刪除題庫「'+names+'」'}？\n僅移除題庫，不刪除學習紀錄。`))return;
  if(prompt(`防止誤刪：請輸入「${code}」確認。`)!==code){message('已取消刪除。');return;}
  try{
   const ids=all?removeAllImportedBanks():(removeSubject(selected.id),[selected.id]);
   hideBuiltins(ids);if(!all&&selected.id===b.subjectId&&subjectsNewestFirst().length)setActiveSubject(subjectsNewestFirst()[0].id);state.session=null;state.revealed.clear();
   await switchBank();if(state.bank)message(`已刪除 ${ids.length} 份題庫，學習紀錄保留。`);
  }catch(e){message(`刪除失敗：${e.message}`,true);}
 };
 /** 題庫匯出與學習紀錄分離：下載可再次匯入的原始 JSON，而非個人資料備份。 */
 document.getElementById('exportQuestionBank').onclick=()=>{
  try{
   const imported=readImportedBank();
   if(!imported?.raw || imported.bank.subjectId!==b.subjectId)throw new Error('找不到目前科目的原始題庫。');
   // 輸出前使用與「題庫匯入」相同的驗證程序，避免產生不可載入的 JSON。
   const verified=validateImportedBank(JSON.stringify(imported.raw));
   if(verified.bank.subjectId!==b.subjectId)throw new Error('題庫識別碼不一致，已停止下載。');
   const safeId=b.subjectId.replace(/[^a-zA-Z0-9_-]/g,'_');
   downloadJson(`題檔即練-${safeId}-題庫.json`,verified.raw);
   message(`已下載「${b.subjectName}」題庫（${verified.bank.questions.length} 題）。可使用「匯入／更新題庫」重新載入。`,false,'exportQuestionBankMessage');
  }catch(e){message(`匯出失敗：${e.message}`,true,'exportQuestionBankMessage');}
 };
 document.getElementById('resetProgress').onclick=()=>{if(!confirm('確定清除所有學習紀錄、錯題、收藏及練習歷史？此操作無法復原。'))return;try{resetLearning(b.subjectId);state.session=null;settingsPage();const notice=document.getElementById('settingsMessage');if(notice){notice.textContent='已清除目前科目的學習紀錄，題庫保留。';notice.className='notice';}}catch(e){message(e.message,true);}};
}

function favoriteControl(q,progress){
 const isFavorite=!!progress[q.id]?.favorite;
 return `<button type="button" class="btn btn-quiet favorite-toggle" data-favorite="${esc(q.id)}" aria-pressed="${isFavorite}" title="${isFavorite?'取消收藏':'收藏題目'}">${icon('star')}${isFavorite?'已收藏':'收藏'}</button>`;
}
function wireFavorites(root=content){
 root.querySelectorAll('[data-favorite]').forEach(btn=>btn.onclick=()=>{
  const progress=loadProgress(state.bank.subjectId);
  toggleFavorite(progress,btn.dataset.favorite);
  saveProgress(state.bank.subjectId,progress);
  render();
 });
}
function beginSelection(questions,mode){
 if(!questions.length){alert('目前沒有符合條件的題目。');return;}
 if(state.session&&!state.session.finished&&!confirm('目前有尚未結算的練習。確定放棄目前練習並開始新練習嗎？（已確認的作答紀錄仍會保留）'))return;
 state.session={ids:questions.map(q=>q.id),answers:{},index:0,mode,startedAt:new Date().toISOString(),finished:false};
 focusPractice=true; // 從題庫、錯題本或收藏進入作答時都啟用專注模式
 saveSession(state.bank.subjectId,state.session);
 navigate('practice');
}
function beginFilteredPractice(mode,chapter='all'){
 const progress=loadProgress(state.bank.subjectId);
 let questions=candidates(state.bank,progress,mode);
 if(chapter!=='all')questions=questions.filter(q=>q.chapterId===chapter);
 beginSelection(questions,mode);
}
function chapterSelect(selected,kind){return `<select class="field" id="${kind}Chapter"><option value="all">所有章節</option>${state.bank.chapters.map(ch=>`<option value="${esc(ch.id)}" ${selected===ch.id?'selected':''}>${esc(ch.title)}</option>`).join('')}</select>`;}
function wrongPage(){
 const progress=loadProgress(state.bank.subjectId);
 const mistakes=state.bank.questions.filter(q=>Number(progress[q.id]?.wrong)>0);
 const pending=mistakes.filter(q=>!progress[q.id].mastered);
 const mastered=mistakes.filter(q=>progress[q.id].mastered);
 let visible=mistakes.filter(q=>(state.wrongChapter==='all'||q.chapterId===state.wrongChapter)&&(state.wrongStatus==='all'||mistakeStatus(progress[q.id])===state.wrongStatus));
 content.innerHTML=title('錯題本','同一題連續答對 3 次就算掌握，再答錯會回到待複習。')+
 statStrip([['待複習',`${pending.length} 題`],['已掌握',`${mastered.length} 題`],['曾答錯',`${mistakes.length} 題`]])+
 `<div class="toolbar wrong-toolbar">${chapterSelect(state.wrongChapter,'wrong')}<select class="field" id="wrongStatus"><option value="all">所有錯題</option><option value="review" ${state.wrongStatus==='review'?'selected':''}>待訂正</option><option value="corrected" ${state.wrongStatus==='corrected'?'selected':''}>已訂正、未掌握</option><option value="mastered" ${state.wrongStatus==='mastered'?'selected':''}>已掌握</option></select><button class="btn" id="practiceWrong" ${!pending.length?'disabled':''}>練習待複習錯題（${pending.length}）</button><button class="btn btn-secondary" id="practiceVisibleWrong" ${!visible.length?'disabled':''}>練習目前篩選（${visible.length}）</button></div>`+
 `<section class="question-list">${visible.length?visible.map(q=>{const r=progress[q.id],status=mistakeStatus(r);return `<article class="panel question-card"><div class="question-head"><span class="source">${esc(q.chapterTitle)} 第 ${qNo(q)} 題</span><span class="status-pill">${status==='mastered'?'已掌握':status==='corrected'?'已訂正，繼續複習':'待訂正'}</span></div><div class="question-text">${renderQuestionBody(q)}</div><div class="record-meta">答錯 ${fmt(r.wrong)} 次 · 連續答對 ${fmt(r.streak||0)} 次 · 最近答錯：${esc(r.lastWrongAt?new Date(r.lastWrongAt).toLocaleString('zh-TW'):'時間不明')}</div><div class="answer-panel"><div><b>正確答案：</b>${esc(Array.isArray(q.answer)?q.answer.join('、'):q.answer)}${q.options.length?' — '+esc(plainText(q.options.filter(([k])=>Array.isArray(q.answer)?q.answer.includes(k):k===q.answer).map(([,v])=>v).join('、'))):''}</div><div><b>解析：</b><span class="preline">${renderMarkdown(q.explanation||'這題沒有解析')}</span></div></div><div class="tool-actions">${favoriteControl(q,progress)}<label class="inline-check"><input type="checkbox" data-corrected="${esc(q.id)}" ${r.corrected?'checked':''}> 標記已訂正</label><button class="btn btn-secondary" data-practice-one="${esc(q.id)}">練習本題</button></div></article>`;}).join(''):`<p class="panel empty">${mistakes.length?'這個篩選條件下沒有錯題。':'還沒有錯題。結算練習後，答錯的題目會自動收進這裡。'}</p>`}</section>`;
 document.getElementById('wrongChapter').onchange=e=>{state.wrongChapter=e.target.value;wrongPage();};
 document.getElementById('wrongStatus').onchange=e=>{state.wrongStatus=e.target.value;wrongPage();};
 document.getElementById('practiceWrong').onclick=()=>beginFilteredPractice('wrong');
 document.getElementById('practiceVisibleWrong').onclick=()=>beginSelection(visible,'wrong');
 content.querySelectorAll('[data-corrected]').forEach(el=>el.onchange=()=>{const p=loadProgress(state.bank.subjectId);markCorrected(p,el.dataset.corrected,el.checked);saveProgress(state.bank.subjectId,p);wrongPage();});
 content.querySelectorAll('[data-practice-one]').forEach(el=>el.onclick=()=>beginSelection([state.bank.questionMap.get(el.dataset.practiceOne)],'wrong'));
 wireFavorites();
}
function favoritesPage(){
 const progress=loadProgress(state.bank.subjectId);
 const all=state.bank.questions.filter(q=>progress[q.id]?.favorite);
 const visible=all.filter(q=>state.favoriteChapter==='all'||q.chapterId===state.favoriteChapter);
 content.innerHTML=title('收藏題目')+
 `<div class="toolbar">${chapterSelect(state.favoriteChapter,'favorite')}<button class="btn" id="practiceFavorite" ${!visible.length?'disabled':''}>練習目前收藏（${visible.length}）</button></div><p class="muted list-count">共 ${visible.length} 題</p>`+
 `<section class="question-list">${visible.length?visible.map(q=>{const r=progress[q.id];return `<article class="panel question-card"><div class="question-head"><span class="source">${esc(q.chapterTitle)} 第 ${qNo(q)} 題</span>${favoriteControl(q,progress)}</div><div class="question-text">${renderQuestionBody(q)}</div><div class="option-list">${q.options.map(([k,v])=>`<div class="option"><b>${esc(k)}</b>${renderOptionValue(v)}</div>`).join('')}</div><label class="note-label" for="note-${esc(q.id)}">個人備註</label><textarea class="field note-field" id="note-${esc(q.id)}" data-note="${esc(q.id)}" rows="3" placeholder="記錄你想複習的重點…">${esc(r.note||'')}</textarea><div class="tool-actions"><small class="muted">備註會自動儲存</small><button class="btn btn-secondary" data-practice-one="${esc(q.id)}">練習本題</button></div></article>`;}).join(''):'<p class="panel empty">還沒有收藏。練習時按題目右上角的「收藏」，就會出現在這裡。</p>'}</section>`;
 document.getElementById('favoriteChapter').onchange=e=>{state.favoriteChapter=e.target.value;favoritesPage();};
 document.getElementById('practiceFavorite').onclick=()=>beginSelection(visible,'favorites');
 content.querySelectorAll('[data-note]').forEach(el=>{
  const store=()=>{const p=loadProgress(state.bank.subjectId);setFavoriteNote(p,el.dataset.note,el.value);saveProgress(state.bank.subjectId,p);};
  el.onchange=store;el.onblur=store;
 });
 content.querySelectorAll('[data-practice-one]').forEach(el=>el.onclick=()=>beginSelection([state.bank.questionMap.get(el.dataset.practiceOne)],'favorites'));
 wireFavorites();
}
function captureDraft(question,session){
 const form=document.getElementById('answerForm');
 if(!form||session.answers[question.id]?.confirmed)return;
 let value;
 if(question.type==='single')value=form.querySelector('input[name=answer]:checked')?.value;
 else if(question.type==='multiple')value=[...form.querySelectorAll('input[name=answer]:checked')].map(el=>el.value);
 else if(['text','essay'].includes(question.type))value=form.querySelector('#textAnswer')?.value;
 else if(question.type==='boolean')value=form.querySelector('input[name=answer]:checked')?.value;
 if(value===undefined)return;
 session.answers[question.id]={...session.answers[question.id],value,confirmed:false};
 saveSession(state.bank.subjectId,session);
}
function selectedAnswer(value){return value===undefined||value===null||value===''||(Array.isArray(value)&&!value.length)?'未作答':Array.isArray(value)?value.join('、'):String(value);}
/**
 * 結算後的逐題檢討清單。
 * 正確選項與使用者選錯的選項使用不同色彩及明確的文字標記；
 * 練習尚未結算時，不會顯示這份完整答案清單。
 */
function reviewDetails(session,wrongOnly=true){
 const items=session.ids.map((id,index)=>({question:state.bank.questionMap.get(id),answer:session.answers[id],index})).filter(x=>x.question&&(!wrongOnly||(x.answer?.confirmed&&!x.answer.correct)));
 if(!items.length)return `<div class="empty">${wrongOnly?'本次沒有答錯的題目。':'沒有可查看的題目。'}</div>`;
 return items.map(({question:q,answer:a,index})=>`<article class="panel question-card"><div class="question-head"><span class="source">第 ${index+1} 題（${esc(q.chapterTitle)} 第 ${qNo(q)} 題）</span><span class="status-pill ${!a?.confirmed?'result-unanswered':a.correct?'result-correct':'result-wrong'}">${!a?.confirmed?'未作答':a.correct?'答對':'答錯'}</span>${a?.needsReview?'<span class="status-pill review-needed">看過詳解</span>':''}</div><div class="question-text">${renderQuestionBody(q)}</div><div class="option-list result-options">${q.options.map(([k,v])=>{const selected=Array.isArray(a?.value)?a.value.includes(k):String(a?.value??'')===k;const correct=Array.isArray(q.answer)?q.answer.includes(k):String(q.answer)===k;const cls=correct?'review-option-correct':selected&&a?.confirmed?'review-option-wrong':'';const tag=correct?'<span class="review-choice-label">正確答案</span>':selected&&a?.confirmed?'<span class="review-choice-label">你的選擇</span>':'';return `<div class="option ${cls}"><b>${esc(k)}</b>${renderOptionValue(v)}${tag}</div>`;}).join('')}</div><p class="review-my-answer ${!a?.confirmed?'':a.correct?'answer-correct':'answer-wrong'}"><b>你的答案：</b>${esc(selectedAnswer(a?.value))}</p><div class="answer-panel ${a?.correct?'correct-panel':'incorrect-panel'}"><div><b>正確答案：</b>${esc(selectedAnswer(q.answer))}</div><div><b>解析：</b><span class="preline">${renderMarkdown(q.explanation||'這題沒有解析')}</span></div></div></article>`).join('');
}
function finishCurrentSession(session,question){
 if(question)captureDraft(question,session);
 const pending=session.ids.filter(id=>!session.answers[id]?.confirmed);
 const toGrade=pending.filter(id=>{if(state.bank.questionMap.get(id)?.type==='essay')return false;
  const a=session.answers[id];return a&&a.value!==undefined&&a.value!==null&&a.value!==''&&(!Array.isArray(a.value)||a.value.length>0);
 });
 const unanswered=pending.length-toGrade.length;
 if(!confirm(`即將結算練習。\n尚未確認但已選答案：${toGrade.length} 題（將自動確認計分）\n完全未作答：${unanswered} 題（不計入答對或答錯）\n確定結算嗎？`))return;
 const progress=loadProgress(state.bank.subjectId);
 finalizeDraftAnswers(session,state.bank,progress);
 saveProgress(state.bank.subjectId,progress);
 session.finished=true;session.finishedAt=new Date().toISOString();
 saveSession(state.bank.subjectId,session);
 const result=sessionResult(session);
 addHistory(state.bank.subjectId,{...result,mode:session.mode,startedAt:session.startedAt,finishedAt:session.finishedAt,ids:[...session.ids],answers:structuredClone(session.answers)});
 practicePage();
 window.scrollTo(0,0);
}
/** 刷題頁面控制器：管理建立練習、作答、結算與結果切換。 */
function practicePage(){
 // 已結算的練習再次開啟時，顯示建立練習設定；歷史成績仍保存在 history。
 const session=state.session;
 if(!session){
  focusPractice=false; syncFocusLayout(); // 建立練習設定不屬於正式作答，側欄可正常使用。
  const chapters=state.bank.chapters;
  content.innerHTML=title('開始練習')+`<div class="panel practice-setup"><form id="practiceSetup"><label>要練哪些題<select class="field" id="mode"><option value="all">全部題目</option><option value="chapter">章節練習</option><option value="random">隨機練習</option><option value="unpracticed">未練習題目</option><option value="wrong">待複習錯題</option><option value="favorites">收藏題目</option></select></label><label id="chapterField">章節<select class="field" id="practiceChapter">${chapters.map(ch=>`<option value="${esc(ch.id)}">${esc(ch.title)}（${ch.count} 題）</option>`).join('')}</select></label><label>題數<span class="practice-count-row"><input class="field" type="number" id="practiceCount" min="1" value="20" required><button class="btn btn-secondary chapter-full-count" id="fullChapterCount" type="button" hidden>完整章節（0 題）</button></span></label><label class="inline-check"><input type="checkbox" id="randomOrder"> 打亂題目順序</label><p class="muted" id="availableHint"></p><button class="btn" type="submit">開始練習</button></form></div>`;
  const mode=document.getElementById('mode'),ch=document.getElementById('practiceChapter'),count=document.getElementById('practiceCount'),hint=document.getElementById('availableHint'),fullCount=document.getElementById('fullChapterCount');
  // 完整章節題數必須以實際可出題數量計算，而不是寫死各章題數。
  // 同時使用 candidates() 的結果來設定輸入上限，避免快速選項與正式抽題不一致。
  const refresh=()=>{
   const n=candidates(state.bank,loadProgress(state.bank.subjectId),mode.value,ch.value).length;
   const chapterMode=mode.value==='chapter';
   ch.disabled=!chapterMode;
   document.getElementById('chapterField').hidden=!chapterMode;
   count.max=String(n);
   if(Number(count.value)>n)count.value=String(n);
   // 只有章節練習顯示快速選項；切換科目、章節或練習模式時重新計算。
   fullCount.hidden=!chapterMode;
   fullCount.disabled=!n;
   fullCount.textContent=`完整章節（${n} 題）`;
   hint.textContent=n?`可以練 ${n} 題`:'目前沒有符合的題目';
   document.querySelector('#practiceSetup button[type=submit]').disabled=!n;
  };
  fullCount.onclick=()=>{const n=candidates(state.bank,loadProgress(state.bank.subjectId),mode.value,ch.value).length;if(mode.value==='chapter'&&n>0)count.value=String(n);};
  mode.onchange=refresh;ch.onchange=refresh;refresh();
  document.getElementById('practiceSetup').onsubmit=e=>{e.preventDefault();const pool=selectQuestions(state.bank,loadProgress(state.bank.subjectId),{mode:mode.value,chapter:ch.value,count:count.value,random:document.getElementById('randomOrder').checked});if(!pool.length)return;state.session={ids:pool.map(q=>q.id),answers:{},index:0,mode:mode.value,startedAt:new Date().toISOString(),finished:false};saveSession(state.bank.subjectId,state.session);focusPractice=true;syncFocusLayout();practicePage();window.scrollTo(0,0);};return;
 }
 if(session.finished){focusPractice=false;syncFocusLayout();const r=sessionResult(session);const missing=r.total-r.answered;content.innerHTML=title('練習結果')+`<section class="lead result-lead"><div class="lead-main"><p class="result-score">${r.answered?`${Math.round(r.accuracy)}<small>%</small>`:'—'}</p><p>答對 ${r.correct} 題，答錯 ${r.wrong} 題${missing?`，未作答 ${missing} 題（不計分）`:''}</p></div><div class="lead-actions"><button class="btn" id="newPractice">再練一次</button><button class="btn btn-quiet" id="goHome">回首頁</button></div></section><div class="section-header"><h2 class="section-title">題目與解析</h2><button class="btn btn-secondary" id="showAllReview">只看答錯題目</button></div><section id="reviewResults" class="question-list">${reviewDetails(session,false)}</section>`;document.getElementById('newPractice').onclick=()=>{state.session=null;saveSession(state.bank.subjectId,null);practicePage();window.scrollTo(0,0);};document.getElementById('goHome').onclick=()=>navigate('dashboard');document.getElementById('showAllReview').onclick=()=>{const el=document.getElementById('reviewResults'),btn=document.getElementById('showAllReview');const wrongOnly=btn.dataset.wrong!=='yes';el.innerHTML=reviewDetails(session,wrongOnly);btn.dataset.wrong=wrongOnly?'yes':'no';btn.textContent=wrongOnly?'查看全部題目':'只看答錯題目';};return;}

 const index=session.index, q=state.bank.questionMap.get(session.ids[index]);
 if(!q){content.innerHTML='<div class="error">無法找到目前題目，請重新載入。</div>';return;}
 const previous=session.answers[q.id]||{}, confirmed=!!previous.confirmed, isLast=index===session.ids.length-1;
 const answerHtml=confirmed?`<div class="answer-panel ${previous.correct?'correct-panel':'incorrect-panel'}" role="status"><strong>${previous.correct?'答對了':'答錯了'}</strong><div><b>正確答案：</b>${esc(Array.isArray(q.answer)?q.answer.join('、'):q.answer)}</div><div><b>題目解析：</b><span class="preline">${renderMarkdown(q.explanation||'這題沒有解析')}</span></div></div>`:'';
 const peekHtml=previous.needsReview&&!confirmed?`<div class="answer-panel review-peek-panel" role="region" aria-label="本題詳解"><div><b>正確答案：</b>${esc(selectedAnswer(q.answer))}</div><div><b>解析：</b><span class="preline">${renderMarkdown(q.explanation||'這題沒有解析')}</span></div><p class="small-note">看詳解不影響計分，這題會標記為「看過詳解」。</p></div>`:'';
 const inputHtml=q.type==='single'||q.type==='multiple'?`<div class="answer-options">${q.options.map(([key,value])=>`<label class="answer-option ${confirmed&&((Array.isArray(previous.value)?previous.value:[previous.value]).includes(key))?'chosen':''}"><input name="answer" type="${q.type==='single'?'radio':'checkbox'}" value="${esc(key)}" ${((Array.isArray(previous.value)?previous.value:[previous.value]).includes(key))?'checked':''} ${confirmed?'disabled':''}><div class="answer-option-content"><strong class="option-key">${esc(key)}</strong>${renderOptionValue(value)}</div></label>`).join('')}</div>`:q.type==='boolean'?`<div class="answer-options">${(q.options.length?q.options:[['true','正確／是'],['false','錯誤／非']]).map(([key,val])=>`<label class="answer-option"><input type="radio" name="answer" value="${esc(key)}" ${String(previous.value)===key?'checked':''} ${confirmed?'disabled':''}><div class="answer-option-content"><strong class="option-key">${key==='true'?'○':key==='false'?'✕':''}</strong>${renderOptionValue(val)}</div></label>`).join('')}</div>`:q.type==='text'?`<label class="input-label">請輸入答案<input id="textAnswer" class="field" value="${esc(previous.value??'')}" ${confirmed?'disabled':''}></label>`:q.type==='essay'?`<label class="input-label">請輸入你的回答<textarea id="textAnswer" class="field essay-field" rows="6" ${confirmed?'disabled':''}>${esc(previous.value??'')}</textarea></label><p class="small-note">問答題不會自動計分，請自己對照參考答案。</p>`:`<div class="notice">目前尚未支援此題型。</div>`;
 const answeredCount=answeredIn(session);
 const total=session.ids.length;
 content.innerHTML=`<div class="quiz"><header class="quiz-bar"><button type="button" class="btn btn-quiet" id="leavePractice" title="進度會保留">${icon('close')}離開</button><div class="quiz-progress"><div class="progress-track"><div class="progress-bar" style="width:${Math.round(answeredCount/total*100)}%"></div></div><span id="answeredText">已答 ${answeredCount} / ${total}</span></div><button type="button" class="btn btn-secondary" id="finishPractice">結算</button></header>
 <div class="quiz-body"><article class="quiz-main"><div class="quiz-meta"><h1>第 ${index+1} 題</h1><span class="source">${esc(q.chapterTitle)} 第 ${qNo(q)} 題${q.type==='multiple'?'，多選':''}</span>${favoriteControl(q,loadProgress(state.bank.subjectId))}</div><div class="practice-question">${renderQuestionBody(q)}</div><form id="answerForm">${inputHtml}${confirmed||previous.needsReview?'':'<button class="btn btn-quiet peek" type="button" id="peekExplanation">看詳解</button>'}</form>${peekHtml}${answerHtml}</article>
 <aside class="answer-card" id="answerCard"><div class="answer-card-head"><h2>答案卡</h2><button type="button" class="btn btn-quiet" id="closeCard" aria-label="關閉答案卡">${icon('close')}</button></div><div class="answer-card-grid">${session.ids.map((id,i)=>`<button type="button" data-goto="${i}" class="${hasAnswer(session.answers[id])?'answered':''}${session.answers[id]?.needsReview?' flagged':''}" ${i===index?'aria-current="true"':''} aria-label="第 ${i+1} 題${hasAnswer(session.answers[id])?'，已答':''}">${i+1}</button>`).join('')}</div><p class="small-note">填滿是已答，黃點是看過詳解。</p></aside></div>
 <nav class="quiz-nav" aria-label="題目切換"><button type="button" class="btn btn-secondary" id="previousQuestion" ${index===0?'disabled':''}>${icon('left')}上一題</button><button type="button" class="btn btn-quiet" id="openCard" aria-controls="answerCard">${icon('grid')}答案卡</button><button type="button" class="btn" id="nextQuestion">${isLast?'結算':`下一題${icon('right')}`}</button></nav></div>`;
 wireFavorites();
 // 查看詳解不呼叫 grade / recordAnswer，避免提前計分、重複計分或改變結算功能。
 const peekButton=document.getElementById('peekExplanation');
 if(peekButton) peekButton.onclick=()=>{
   captureDraft(q,session); // 保留目前已填答案
   session.answers[q.id]={...session.answers[q.id],confirmed:false,needsReview:true};
   saveSession(state.bank.subjectId,session);
   practicePage();
 };
 const updateDraft=()=>{captureDraft(q,session);const n=answeredIn(session);content.querySelector('.progress-bar').style.width=`${Math.round(n/total*100)}%`;document.getElementById('answeredText').textContent=`已答 ${n} / ${total}`;card.querySelector('[aria-current]').classList.toggle('answered',hasAnswer(session.answers[q.id]));};
 const card=document.getElementById('answerCard'),grid=card.querySelector('.answer-card-grid');
 const showCurrent=()=>{const cur=grid.querySelector('[aria-current]');grid.scrollTop=cur.offsetTop-grid.offsetTop-grid.clientHeight/2;};
 const goTo=i=>{captureDraft(q,session);session.index=i;saveSession(state.bank.subjectId,session);practicePage();window.scrollTo(0,0);};
 showCurrent();
 grid.onclick=e=>{const b=e.target.closest('[data-goto]');if(b)goTo(Number(b.dataset.goto));};
 document.getElementById('openCard').onclick=()=>{card.classList.toggle('open');showCurrent();};
 document.getElementById('closeCard').onclick=()=>card.classList.remove('open');
 document.getElementById('answerForm').onchange=updateDraft;
 document.getElementById('answerForm').oninput=()=>{if(['text','essay'].includes(q.type))updateDraft();};
 document.getElementById('previousQuestion').onclick=()=>goTo(index-1);
 document.getElementById('nextQuestion').onclick=()=>isLast?finishCurrentSession(session,q):goTo(index+1);
 document.getElementById('leavePractice').onclick=()=>{captureDraft(q,session);navigate('dashboard');};
 document.getElementById('finishPractice').onclick=()=>finishCurrentSession(session,q);
}

function render(){if(!state.bank){showFirstImport();return;} if(state.page==='dashboard')dashboard();else if(state.page==='bank')bankPage();else if(state.page==='settings')settingsPage();else if(state.page==='practice')practicePage();else if(state.page==='wrong')wrongPage();else if(state.page==='favorites')favoritesPage();else statsPage();}
function showFirstImport(error='') {
 state.bank=null;
 content.innerHTML=title('匯入題庫')+
 `<section class="panel settings-group"><p class="muted">題庫只會存在這個瀏覽器，不會上傳。</p><label class="input-label" for="firstBankUpload">選擇題庫 JSON 或 ZIP<input class="field" id="firstBankUpload" type="file" accept=".json,.zip,application/json,application/zip"></label><button class="btn" id="firstBankImport">匯入題庫</button><p id="firstBankMessage" class="small-note" role="alert">${esc(error)}</p></section>`;
 document.getElementById('firstBankImport').onclick=async()=>{
   const msg=document.getElementById('firstBankMessage');
   try { const bank=await importQuizFile(document.getElementById('firstBankUpload'));state.bank=bank;setMediaSubject(bank.subjectId);state.session=loadSession(bank.subjectId);if(state.session?.ids?.some(id=>!bank.questionMap.has(id))){state.session=null;saveSession(bank.subjectId,null);}navigate('dashboard'); }
   catch(e){msg.textContent=e.message;}
 };
}
/**
 * 內建題庫清單：由舊到新。新增科目請加在最後一行，選單會顯示在最上面。
 * 要讓所有裝置都預設封存某科，在該行加上第三個值，例如：['id','data/檔名.json','封存'],
 */
const BUILTIN_BANKS=[
  ['java-midterm','data/java-midterm.json','封存'],
  ['computer-literacy-midterm-150','data/embedded-midterm.json','封存'],
  ['work-study-ergonomics-midterm','data/ergonomics-midterm.json','封存'],
  ['java-final','data/java-final.json'],
  ['smart-env-final','data/smart-env-final.json'],
  ['embedded-final','data/embedded-final.json'],
];
/** 封存狀態：使用者在本機的選擇優先，其次才是內建清單的預設。 */
const ARCHIVE_KEY='tidang:archived:v1';
function archiveMap(){try{const v=JSON.parse(localStorage.getItem(ARCHIVE_KEY)||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch{return {};}}
function setArchived(id,archived){localStorage.setItem(ARCHIVE_KEY,JSON.stringify({...archiveMap(),[id]:!!archived}));}
function isArchived(id){const v=archiveMap()[id];return typeof v==='boolean'?v:BUILTIN_BANKS.some(([x,,flag])=>x===id&&flag==='封存');}
/** 使用中的科目，最新加入的排最上面。 */
function subjectsNewestFirst(){return listSubjects().filter(x=>!isArchived(x.id)).reverse();}
function archivedSubjects(){return listSubjects().filter(x=>isArchived(x.id)).reverse();}
/** 目前科目若已封存，改用最新的使用中科目；全部都封存時取回最新一科。 */
function ensureUsableSubject(){
 const list=listSubjects();if(!list.length)return;
 if(!subjectsNewestFirst().length)setArchived(list.at(-1).id,false);
 const usable=subjectsNewestFirst();
 if(!usable.some(x=>x.id===activeSubject()))setActiveSubject(usable[0].id);
}
function archiveCard(){
 const row=(x,to)=>`<div class="record-delete-row"><span>${esc(x.name)}</span><button type="button" class="btn btn-secondary" data-archive="${esc(x.id)}" data-to="${to}">${to?'封存':'移回使用中'}</button></div>`;
 const archived=archivedSubjects();
 return `<section class="panel settings-group settings-archive-card"><h2>我的科目</h2><p class="muted">封存的科目不會出現在選單，題庫和學習紀錄都會保留。</p><div>${subjectsNewestFirst().map(x=>row(x,1)).join('')}</div>${archived.length?`<h3>已封存（${archived.length}）</h3><div>${archived.map(x=>row(x,0)).join('')}</div>`:''}<p id="archiveMessage" class="small-note" role="status" aria-live="polite"></p></section>`;
}
/** 全部科目的學習紀錄備份。 */
function createFullBackup(){return {format:'tidang-full-backup',version:1,exportedAt:new Date().toISOString(),archived:archiveMap(),subjects:listSubjects().map(x=>({name:x.name,...createBackup(x.id)}))};}
/** 全部驗證通過才回傳，避免只還原一半。 */
function parseFullBackup(text){
 let data;try{data=JSON.parse(text);}catch{throw new Error('檔案不是有效的 JSON。');}
 if(data?.format!=='tidang-full-backup'||data.version!==1||!Array.isArray(data.subjects)||!data.subjects.length)throw new Error('這不是學習紀錄備份檔。');
 const have=new Set(listSubjects().map(x=>x.id)),seen=new Set();
 for(const x of data.subjects){
  if(!x||!/^[a-zA-Z0-9_-]{1,70}$/.test(x.subjectId)||seen.has(x.subjectId))throw new Error('備份中的科目識別碼無效。');
  seen.add(x.subjectId);validateBackup(x,x.subjectId);
  if(!have.has(x.subjectId)&&!x.importedBank)throw new Error(`備份缺少「${x.name||x.subjectId}」的題庫。`);
 }
 return data;
}
function restoreFullBackup(data){
 const current=activeSubject(),have=new Set(listSubjects().map(x=>x.id));
 for(const x of data.subjects){
  // 這台裝置已有的題庫維持不變，只還原紀錄；沒有的才連題庫一起加入。
  const own=have.has(x.subjectId)?createBackup(x.subjectId).importedBank:null;
  restoreBackup({...x,importedBank:own||x.importedBank},x.subjectId);
  if(!have.has(x.subjectId)){registerSubject(x.importedBank,x.subjectId);unhideBuiltin(x.subjectId);}
 }
 for(const x of data.subjects){const v=data.archived?.[x.subjectId];if(typeof v==='boolean')setArchived(x.subjectId,v);}
 if(current)setActiveSubject(current);
}
/** 讓各裝置的內建科目順序一致；自行匯入的科目維持原位置。 */
function sortBuiltinSubjects(){
 const list=listSubjects(),order=BUILTIN_BANKS.map(([id])=>id);
 const sorted=list.filter(x=>order.includes(x.id)).sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
 localStorage.setItem('quizflow:subjects:v2',JSON.stringify(list.map(x=>order.includes(x.id)?sorted.shift():x)));
}
async function initializeSite(){
 try{
  migrateLegacy();
  // Register each publicly hosted subject once. Never overwrite locally edited banks,
  // change an existing subject selection, or erase progress/session history.
  const originalSelection=activeSubject();
  for(const [expectedId,url] of BUILTIN_BANKS){
   if(listSubjects().some(x=>x.id===expectedId)||hiddenBuiltins().includes(expectedId))continue;
   try{
    const response=await fetch(url,{cache:'no-cache'});
    if(!response.ok)throw new Error(`HTTP ${response.status}`);
    const raw=await response.json();
    const {bank}=validateImportedBank(JSON.stringify(raw));
    if(bank.subjectId!==expectedId)throw new Error('內建題庫識別碼與清單不符');
    saveImportedBank(raw);
   }catch(error){console.warn('內建科目載入失敗：',expectedId,error);}
  }
  sortBuiltinSubjects();
  if(originalSelection&&listSubjects().some(x=>x.id===originalSelection))setActiveSubject(originalSelection);
  ensureUsableSubject();
  let imported=readImportedBank();
  if(imported){state.bank=imported.bank;setMediaSubject(state.bank.subjectId);state.session=loadSession(state.bank.subjectId);
   if(state.session&&(!Array.isArray(state.session.ids)||!state.session.answers||state.session.ids.some(id=>!state.bank.questionMap.has(id)))){state.session=null;saveSession(state.bank.subjectId,null);}
   render();
  }else showFirstImport('目前無法載入公開題庫，請自行匯入 JSON 或 ZIP。');
 }catch(e){showFirstImport(`載入失敗：${e.message}`);}
}
initializeSite();
document.addEventListener('pet-toggled',()=>{const el=document.getElementById('petToggle');if(el)el.checked=!isPetHidden();});

// Delegated private page image viewer, initialized once.
content.addEventListener('click', async event=>{
 const btn=event.target.closest('[data-source-page]');if(!btn)return;
 const q=state.bank?.questionMap.get(btn.dataset.sourcePage);const box=btn.parentElement.querySelector('[data-source-output]');if(!q||!box)return;
 box.replaceChildren();
 for(const path of q.referenceImages||[]){try{const blob=await getMedia(path);if(!blob){const p=document.createElement('p');p.textContent='沒有圖片資料，請重新匯入完整 ZIP：'+path;box.append(p);continue;}const img=document.createElement('img');const url=URL.createObjectURL(blob);img.src=url;img.className='reference-page';img.alt='教材原頁，含答案與解析';img.onload=()=>URL.revokeObjectURL(url);img.onerror=()=>URL.revokeObjectURL(url);box.append(img);}catch(e){box.textContent='圖片讀取失敗：'+e.message;}}
});

// 科目切換快捷入口，從本機索引讀取，不會曝光私人題庫。
function renderSubjectQuickSwitch(){
 const list=subjectsNewestFirst();
 document.querySelectorAll('.subject-tag').forEach(tag=>{
  const sel=document.createElement('select');sel.className='field';sel.setAttribute('aria-label','切換科目');
  for(const x of list){const opt=document.createElement('option');opt.value=x.id;opt.textContent=x.name;opt.selected=x.id===activeSubject();sel.append(opt);}
  if(!list.length){const opt=document.createElement('option');opt.textContent='尚未匯入科目';sel.append(opt);sel.disabled=true;}
  sel.onchange=async()=>{setActiveSubject(sel.value);await switchBank();navigate('dashboard');};
  tag.replaceChildren(sel);
 });
}
const renderOriginal=render;render=()=>{renderSubjectQuickSwitch();renderOriginal();updatePet();};renderSubjectQuickSwitch();
updatePet(); // 題庫已在本機時，首頁會在上面這行之前就畫好，這裡補上小人物的台詞
