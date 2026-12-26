/** 左側選單下方的小人物。圖片分層以 CSS 做動作，只在電腦顯示，答題中不出現，不需要任何 API。 */
const HIDDEN_KEY='tidang:pet-hidden:v1';
const PHONE_AFTER=40000,SLEEP_AFTER=150000,HIDE_MS=1100;
/** 每句話都配一個動作與表情：[台詞, 姿勢, 毫秒]。 */
const CHEERS=[
 ['有練就有進步，繼續！','is-happy',2600],
 ['錯了也沒關係，回來再看一次就好。','is-smile',4000],
 ['我陪你一起看書。','is-read',5000],
 ['今天也很努力，給你慶祝一下！','is-cheer',2600],
 ['累了就瞇一下，我也是……','is-sleep',4500],
];
const EXCUSES=['……我沒有在滑手機。','……剛剛是在查單字。','……我只是在看時間。'];
/**
 * 十組動作與使用情境（全部都是正面，沒有轉身）：
 *  1 is-wave    打招呼：第一次使用、三天以上沒來
 *  2 is-point   指方向：有沒做完的練習、錯題累積 10 題以上
 *  3 is-smile   微笑：平常進度、成績不錯、整科練完
 *  4 is-happy   開心跳：點她時的鼓勵
 *  5 is-cheer   撒彩帶慶祝：成績進步、全部答對
 *  6 is-worry   擔心：成績退步、錯很多、沒有作答
 *  7 is-read    看書：在錯題本複習、點她時陪讀
 *  8 is-phone   偷滑手機：40 秒沒動；被發現時接 is-caught 嚇到、is-hiding 藏到背後
 *  9 is-awkward 尷尬冒汗：睡著被吵醒
 * 10 is-sleep   睡著：兩分半沒動
 */
const POSES=['is-happy','is-smile','is-wave','is-point','is-worry','is-cheer','is-read','is-phone','is-caught','is-hiding','is-awkward','is-sleep'];
const box=document.getElementById('petBox'),recall=document.getElementById('petRecall');
// 平板與手機不顯示；有些平板會自稱電腦，所以也看主要操作方式是不是觸控。
const isComputer=!/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)&&!(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1)&&!matchMedia('(pointer: coarse)').matches;
document.documentElement.classList.toggle('is-computer',isComputer);
const img=(name,cls='')=>`<img src="images/pet/${name}.webp" alt="" class="${cls}" width="284" height="420" draggable="false">`;
if(isComputer)box.innerHTML=`<div class="pet-bubble"><p></p><button type="button" class="pet-close" aria-label="隱藏小人物" title="隱藏">×</button></div>
<button type="button" class="pet" aria-label="小人物，點一下換一句話"><span class="pet-turn"><span class="pet-front">${img('tail','pet-tail')}${img('phone-hidden','pet-peek')}${img('body')}${img('arm-left','pet-arm-l')}${img('arm-right','pet-arm-r')}<span class="pet-head">${img('head')}${img('ear-left','pet-ear-l')}${img('ear-right','pet-ear-r')}${img('blink','pet-blink')}${img('happy','pet-smile')}${img('down','pet-down')}${img('worry','pet-worry')}${img('shock','pet-shock')}${img('glow','pet-glow')}</span><span class="pet-book">${img('page','pet-page')}${img('read')}</span><span class="pet-phone">${img('thumb','pet-thumb')}${img('phone')}</span></span></span><i class="pet-party" aria-hidden="true">${'<b></b>'.repeat(8)}</i><i class="pet-sweat" aria-hidden="true"></i><span class="pet-zzz" aria-hidden="true"><i>z</i><i>z</i><i>z</i></span></button>`;
const bubble=box.querySelector('p'),figure=box.querySelector('.pet');
let line='',base='',cheer=0,excuse=0,stepTimer,phoneTimer,sleepTimer;

export function isPetHidden(){try{return localStorage.getItem(HIDDEN_KEY)==='1';}catch{return false;}}
export function setPetHidden(hidden){
 try{if(hidden)localStorage.setItem(HIDDEN_KEY,'1');else localStorage.removeItem(HIDDEN_KEY);}catch{/* 無法儲存時只影響這次瀏覽 */}
 box.hidden=hidden;recall.hidden=!hidden;
 document.dispatchEvent(new Event('pet-toggled'));
}
function pose(name){
 figure.classList.remove(...POSES);
 void figure.offsetWidth; // 讓同一個動作可以重新播放
 if(name)figure.classList.add(name);
}
/** 一個字一個字出現；先排好全部文字，對話框不會忽大忽小。 */
function show(text){
 bubble.replaceChildren(...[...text].map((ch,i)=>{const s=document.createElement('span');s.textContent=ch;s.style.animationDelay=`${i*35}ms`;return s;}));
}
/** 依序播放 [台詞, 姿勢, 毫秒]，台詞和動作一定同時換；播完回到這一頁的台詞與姿勢。 */
function play(steps){
 clearTimeout(stepTimer);
 const [step,...rest]=steps;
 if(!step){show(line);pose(base);return;}
 const [text,name,ms]=step;
 show(text);pose(name);
 if(ms)stepTimer=setTimeout(()=>play(rest),ms);
}
/** 更新這一頁的台詞與姿勢；first 是先播一次的動作（例如轉一圈）。內容相同時不重播。 */
export function petSay(text,holdPose='',first=''){
 if(!isComputer||(text===line&&holdPose===base))return;
 line=text;base=holdPose;
 if(first){clearTimeout(stepTimer);show(text);pose(first);stepTimer=setTimeout(()=>pose(base),2600);}
 else play([]);
}
function awake(){
 if(figure.classList.contains('is-phone'))play([['！','is-caught',HIDE_MS],[EXCUSES[excuse++%EXCUSES.length],'is-hiding',3600]]);
 else if(figure.dataset.asleep)play([['唔……我沒有睡著。','is-awkward',2600]]);
 delete figure.dataset.asleep;
 clearTimeout(phoneTimer);clearTimeout(sleepTimer);
 phoneTimer=setTimeout(()=>play([['再看一個就好……','is-phone',0]]),PHONE_AFTER);
 sleepTimer=setTimeout(()=>{figure.dataset.asleep='1';play([['呼……呼……','is-sleep',0]]);},SLEEP_AFTER);
}
box.hidden=isPetHidden();recall.hidden=!isPetHidden();
if(isComputer){
 recall.onclick=()=>{setPetHidden(false);play([['我回來了！','is-wave',3000]]);};
 figure.onclick=()=>play([CHEERS[cheer++%CHEERS.length]]);
 box.querySelector('.pet-close').onclick=()=>{setPetHidden(true);};
 for(const type of ['pointerdown','keydown','scroll','pointermove'])window.addEventListener(type,awake,{passive:true});
 awake();
}
