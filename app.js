const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const STORAGE = { settings: 'voidkey.settings.v1', history: 'voidkey.history.v1', presets: 'voidkey.presets.v1', theme: 'voidkey.theme' };
const CHARS = { lowercase:'abcdefghijklmnopqrstuvwxyz', uppercase:'ABCDEFGHIJKLMNOPQRSTUVWXYZ', numbers:'0123456789', symbols:'!@#$%^&*()_+-=[]{};:,.<>/?~' };
const WORDS = ['amber','anchor','apex','arcade','atlas','aurora','bamboo','beacon','binary','bison','blaze','bloom','bolt','breeze','brick','canyon','carbon','cedar','cipher','cloud','cobalt','comet','coral','cosmos','crystal','delta','drift','echo','ember','falcon','fern','flux','forest','frost','galaxy','ghost','glacier','glow','granite','harbor','hazel','helix','horizon','indigo','ion','iris','island','ivory','jade','jungle','karma','kiwi','laser','lemon','lunar','matrix','meadow','meteor','mint','mirage','nebula','neon','night','nova','oasis','ocean','olive','onyx','orbit','oxide','panda','pearl','pixel','plasma','prism','pulse','quantum','quartz','raven','reef','river','rocket','ruby','saber','shadow','signal','silver','solar','sonic','spark','storm','summit','tango','tiger','timber','ultra','vector','velvet','vertex','violet','vortex','wave','willow','winter','zenith','zero'];
const settingsIds = ['length','lowercase','uppercase','numbers','symbols','exclude','custom','requireEach','unique','ambiguous','wordCount','separator','wordCase','phraseNumber','pinLength','noLeadingZero','noPinRepeats','batchCount'];
let currentMode = 'password';
let history = read(STORAGE.history, []);

function read(key, fallback){ try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }
function save(key, value){ localStorage.setItem(key, JSON.stringify(value)); }
function randomInt(max){ if(max <= 0) return 0; const limit = Math.floor(0x100000000 / max) * max; const array = new Uint32Array(1); do crypto.getRandomValues(array); while(array[0] >= limit); return array[0] % max; }
function pick(source){ return source[randomInt(source.length)]; }
function shuffle(items){ for(let i=items.length-1;i>0;i--){ const j=randomInt(i+1); [items[i],items[j]]=[items[j],items[i]]; } return items; }
function value(id){ const el=$('#'+id); return el.type==='checkbox' ? el.checked : el.value; }

function generatePassword(){
  const length=+value('length'), excluded=value('exclude')+(value('ambiguous')?'0OoIl1|':'');
  const groups=['lowercase','uppercase','numbers','symbols'].filter(id=>value(id)).map(id=>[...CHARS[id]].filter(c=>!excluded.includes(c)).join('')).filter(Boolean);
  const custom=[...value('custom')].filter(c=>!excluded.includes(c)).join(''); if(custom) groups.push(custom);
  if(!groups.length) throw new Error('Выберите хотя бы один набор символов');
  let pool=[...new Set(groups.join(''))].join('');
  if(value('unique') && length>pool.length) throw new Error(`Для уникального пароля доступно только ${pool.length} символов`);
  let result=value('requireEach') ? groups.slice(0,length).map(pick) : [];
  while(result.length<length){ const char=pick(pool); if(!value('unique') || !result.includes(char)) result.push(char); }
  return shuffle(result).join('');
}
function generatePhrase(){
  let words=Array.from({length:+value('wordCount')},()=>pick(WORDS));
  const casing=value('wordCase');
  words=words.map(w=>casing==='title'?w[0].toUpperCase()+w.slice(1):casing==='random'&&randomInt(2)?w.toUpperCase():w);
  let result=words.join(value('separator')); if(value('phraseNumber')) result+=value('separator')+String(randomInt(1000)).padStart(3,'0'); return result;
}
function generatePin(){
  const length=+value('pinLength'); let result='';
  while(result.length<length){ let digit=String(randomInt(10)); if(!result && value('noLeadingZero')&&digit==='0') continue; if(value('noPinRepeats')&&result.at(-1)===digit) continue; result+=digit; } return result;
}
function generateOne(){ return currentMode==='password'?generatePassword():currentMode==='phrase'?generatePhrase():generatePin(); }
function entropy(result){
  if(currentMode==='phrase') return +value('wordCount')*Math.log2(WORDS.length)+(value('phraseNumber')?9.97:0);
  if(currentMode==='pin') return result.length*Math.log2(10);
  let size=0; ['lowercase','uppercase','numbers','symbols'].forEach(id=>{if(value(id))size+=CHARS[id].length}); size+=new Set(value('custom')).size; return result.length*Math.log2(Math.max(1,size));
}
function strength(bits){ if(bits<35)return['НИЗКАЯ СТОЙКОСТЬ',25,'#ff5c5c']; if(bits<60)return['СРЕДНЯЯ СТОЙКОСТЬ',52,'#ffbd2e']; if(bits<90)return['ВЫСОКАЯ СТОЙКОСТЬ',78,'#a9dd27']; return['МАКСИМАЛЬНАЯ СТОЙКОСТЬ',100,'var(--accent)']; }
function updateResult(result){
  $('#passwordOutput').value=result; const bits=Math.round(entropy(result)); const [label,width,color]=strength(bits);
  $('#resultMeta').textContent=`≈ ${bits} БИТ ЭНТРОПИИ`; $('#strengthText').textContent=label; $('#strengthText').style.color=color; $('#strengthBar').style.cssText=`width:${width}%;background:${color};box-shadow:0 0 8px ${color}`;
}
function generate(add=true){
  try { const count=+value('batchCount'), results=Array.from({length:count},generateOne); updateResult(results[0]); renderBatch(results); if(add) addHistory(results[0]); persistSettings(); }
  catch(error){ showToast(error.message,true); }
}
function renderBatch(results){ const box=$('#batchResults'); box.hidden=results.length===1; box.innerHTML=results.slice(1).map((r,i)=>`<div class="batch-item"><code>${escapeHtml(r)}</code><button data-copy="${encodeURIComponent(r)}" aria-label="Копировать результат ${i+2}">КОПИЯ</button></div>`).join(''); }
function escapeHtml(text){ return text.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
async function copy(text){ try{ await navigator.clipboard.writeText(text); }catch{ const el=document.createElement('textarea'); el.value=text; document.body.append(el); el.select(); document.execCommand('copy'); el.remove(); } showToast('СКОПИРОВАНО В БУФЕР'); }
function showToast(message,isError=false){ const toast=$('#toast'); toast.textContent=message; toast.style.background=isError?'var(--danger)':'var(--accent)'; toast.classList.add('show'); clearTimeout(showToast.timer); showToast.timer=setTimeout(()=>toast.classList.remove('show'),2200); }
function addHistory(result){ history.unshift({value:result,mode:currentMode,time:Date.now()}); history=history.slice(0,12); save(STORAGE.history,history); renderHistory(); }
function renderHistory(){ $('#history').innerHTML=history.length?history.map((item,i)=>`<div class="history-item"><code>${escapeHtml(item.value)}</code><time>${new Date(item.time).toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'})}</time><button data-history="${i}" aria-label="Копировать">⧉</button></div>`).join(''):'<p class="empty">История пока пуста</p>'; }
function getSettings(){ return Object.fromEntries(settingsIds.map(id=>[id,value(id)])); }
function persistSettings(){ save(STORAGE.settings,{mode:currentMode,values:getSettings()}); }
function loadSettings(){ const data=read(STORAGE.settings,{}); if(data.values) Object.entries(data.values).forEach(([id,v])=>{const el=$('#'+id);if(el)el.type==='checkbox'?el.checked=v:el.value=v}); switchMode(data.mode||'password',false); updateRanges(); }
function switchMode(mode,regenerate=true){ currentMode=mode; $$('.mode').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode)); ['password','phrase','pin'].forEach(m=>$('#'+m+'Controls').hidden=m!==mode); if(regenerate)generate(); }
function updateRanges(){ [['length','lengthValue'],['wordCount','wordCountValue'],['pinLength','pinLengthValue']].forEach(([id,out])=>{const el=$('#'+id); $('#'+out).textContent=el.value; el.style.setProperty('--range',`${(el.value-el.min)/(el.max-el.min)*100}%`)}); }
function applyPreset(name){
  if(name==='standard'){switchMode('password',false); $('#length').value=16; ['lowercase','uppercase','numbers','symbols'].forEach(id=>$('#'+id).checked=true)}
  if(name==='maximum'){switchMode('password',false); $('#length').value=64; ['lowercase','uppercase','numbers','symbols'].forEach(id=>$('#'+id).checked=true)}
  if(name==='memorable'){switchMode('phrase',false); $('#wordCount').value=5; $('#phraseNumber').checked=true}
  if(name==='pin'){switchMode('pin',false); $('#pinLength').value=6; $('#noLeadingZero').checked=true} updateRanges(); generate();
}
function renderCustomPresets(){ const presets=read(STORAGE.presets,[]); $('#customPresets').innerHTML=presets.map((p,i)=>`<button class="outline-button" data-custom-preset="${i}">${escapeHtml(p.name)} · ${p.mode.toUpperCase()}</button>`).join(''); }
function savePreset(){ const name=prompt('Название пресета:'); if(!name?.trim())return; const presets=read(STORAGE.presets,[]); presets.push({name:name.trim(),mode:currentMode,values:getSettings()}); save(STORAGE.presets,presets.slice(-8)); renderCustomPresets(); showToast('ПРЕСЕТ СОХРАНЁН'); }
function loadCustomPreset(i){ const p=read(STORAGE.presets,[])[i]; if(!p)return; Object.entries(p.values).forEach(([id,v])=>{const el=$('#'+id);if(el)el.type==='checkbox'?el.checked=v:el.value=v}); switchMode(p.mode,false);updateRanges();generate(); }

$('#generateButton').addEventListener('click',()=>generate()); $('#copyButton').addEventListener('click',()=>copy($('#passwordOutput').value));
$$('.mode').forEach(b=>b.addEventListener('click',()=>switchMode(b.dataset.mode))); $('#presets').addEventListener('click',e=>{const b=e.target.closest('[data-preset]');if(b)applyPreset(b.dataset.preset)});
$('#advancedToggle').addEventListener('click',()=>{const box=$('#advancedContent');box.hidden=!box.hidden;$('#advancedToggle').textContent=box.hidden?'+ РАСШИРЕННЫЕ НАСТРОЙКИ':'− СКРЫТЬ НАСТРОЙКИ'});
$$('input,select').forEach(el=>el.addEventListener('input',()=>{updateRanges();generate(false)}));
$('#batchResults').addEventListener('click',e=>{const b=e.target.closest('[data-copy]');if(b)copy(decodeURIComponent(b.dataset.copy))});
$('#history').addEventListener('click',e=>{const b=e.target.closest('[data-history]');if(b)copy(history[+b.dataset.history].value)});
$('#clearHistory').addEventListener('click',()=>{history=[];save(STORAGE.history,history);renderHistory()});
$('#savePreset').addEventListener('click',savePreset); $('#customPresets').addEventListener('click',e=>{const b=e.target.closest('[data-custom-preset]');if(b)loadCustomPreset(+b.dataset.customPreset)});
$('#minimizeButton')?.addEventListener('click',()=>window.desktop?.minimize());
$('#maximizeButton')?.addEventListener('click',()=>window.desktop?.maximize());
$('#closeButton')?.addEventListener('click',()=>window.desktop?.close());
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter')generate(); if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='c'&&document.activeElement===document.body){e.preventDefault();copy($('#passwordOutput').value)}});
loadSettings();renderHistory();renderCustomPresets();generate(false);
