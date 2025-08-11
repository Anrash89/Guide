
// Lightweight client-side catalog, filters, search and modal player
const $ = (sel, root=document)=>root.querySelector(sel);
const $$ = (sel, root=document)=>Array.from(root.querySelectorAll(sel));

const state = new URLSearchParams(location.search);
let DATA = [];

async function loadData(){
  const res = await fetch('../content/index.json').catch(()=>fetch('content/index.json'));
  DATA = await res.json();
}

function fmtDuration(s){
  if(!s) return '';
  const m = Math.floor(s/60), ss = String(s%60).padStart(2,'0');
  return `${m}:${ss}`;
}

function unique(arr){ return [...new Set(arr)].filter(Boolean); }

function renderFilters(){
  const categories = unique(DATA.map(x=>x.category)).sort();
  const tags = unique(DATA.flatMap(x=>x.tags||[])).sort();
  const catEl = $('#category'); const typeEl = $('#type'); const tagsEl = $('#tags');

  if(catEl){
    catEl.innerHTML = `<option value="">Все категории</option>` + categories.map(c=>`<option value="${c}">${c}</option>`).join('');
    if(state.get('category')) catEl.value = state.get('category');
    catEl.addEventListener('change', ()=>{ state.set('category', catEl.value); applyState(); });
  }
  if(typeEl){
    if(state.get('type')) typeEl.value = state.get('type');
    typeEl.addEventListener('change', ()=>{ state.set('type', typeEl.value); applyState(); });
  }
  if(tagsEl){
    tagsEl.innerHTML = tags.map(t=>{
      const active = (state.get('tags')||'').split(',').includes(t);
      return `<button class="chip" data-tag="${t}" aria-pressed="${active}">${t}</button>`
    }).join('');
    tagsEl.addEventListener('click', e=>{
      const btn = e.target.closest('button[data-tag]'); if(!btn) return;
      const t = btn.dataset.tag;
      const cur = (state.get('tags')||'').split(',').filter(Boolean);
      if(cur.includes(t)) state.set('tags', cur.filter(x=>x!==t).join(','));
      else state.set('tags', [...cur, t].join(','));
      applyState();
    });
  }
  const q = $('#q');
  if(q){
    if(state.get('q')) q.value = state.get('q');
    q.addEventListener('input', ()=>{ state.set('q', q.value.trim()); applyState(); });
    // keyboard shortcut "/"
    document.addEventListener('keydown', (e)=>{
      if(e.key==='/'){ e.preventDefault(); q.focus(); }
    });
  }
}

function filterItems(items){
  const q = (state.get('q')||'').toLowerCase();
  const cat = state.get('category')||'';
  const type = state.get('type')||'';
  const tags = (state.get('tags')||'').split(',').filter(Boolean);
  return items.filter(it=>{
    if (cat && it.category!==cat) return false;
    if (type && it.type!==type) return false;
    if (tags.length && !tags.every(t=>it.tags.includes(t))) return false;
    if (q){
      const hay = [it.title,it.category,(it.tags||[]).join(' ')].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderGrid(root='#grid'){
  const el = $(root); if(!el) return;
  const items = filterItems(DATA);
  el.innerHTML = items.map(card).join('') || `<div class="badge">Ничего не найдено</div>`;
  el.addEventListener('click', onCardClick);
}

function card(it){
  const dur = it.type==='video' ? `<span class="badge">${fmtDuration(it.duration)}</span>` : '';
  const isNew = it.isNew ? `<span class="badge">Новое</span>` : '';
  return `<a class="card" href="${it.type==='video' ? '#'+it.slug : 'guide/'+it.slug+'.html'}" data-open="${it.slug}">
    <img loading="lazy" src="${it.thumb}" alt="${it.title}">
    <div class="meta">
      <h3>${it.title}</h3>
      <div class="chips">${(it.tags||[]).map(t=>`<span class="chip">${t}</span>`).join(' ')} ${dur} ${isNew}</div>
    </div>
  </a>`;
}

function applyState(){
  const qs = state.toString();
  history.replaceState({}, '', qs?`?${qs}`:location.pathname);
  renderGrid();
}

function onCardClick(e){
  const a = e.target.closest('a.card'); if(!a) return;
  if(a.dataset.open){
    e.preventDefault();
    openModal(a.dataset.open);
  }
}

function openModal(slug){
  const it = DATA.find(x=>x.slug===slug);
  if(!it || it.type!=='video') { location.href = 'guide/'+slug+'.html'; return; }
  const dlg = $('#videoModal');
  const body = $('.body', dlg);
  body.innerHTML = `<video controls src="${it.video}" poster="${it.thumb}"></video>`;
  dlg.showModal();
  history.replaceState({}, '', '#'+slug);
}

function closeModal(){
  const dlg = $('#videoModal'); dlg.close();
  if(location.hash) history.replaceState({}, '', location.pathname + location.search);
}

function initModal(){
  const dlg = $('#videoModal'); if(!dlg) return;
  dlg.addEventListener('click', (e)=>{ if(e.target===dlg) closeModal(); });
  $('#closeModal')?.addEventListener('click', closeModal);
  document.addEventListener('keydown', (e)=>{ if(e.key==='Escape' && dlg.open) closeModal(); });
  // open if hash present
  if(location.hash){
    const slug = location.hash.slice(1);
    setTimeout(()=>openModal(slug), 50);
  }
}

async function bootPage(){
  await loadData();
  renderFilters();
  renderGrid();
  initModal();
}

// Guide page enhancements: build TOC, copy buttons, progress
function bootGuide(){
  const toc = $('#toc'); if(!toc) return;
  const headers = $$('.prose h2');
  if(headers.length){
    toc.innerHTML = `<h4>Оглавление</h4>` + headers.map(h=>{
      const id = h.id || (h.textContent.trim().toLowerCase().replace(/\s+/g,'-').replace(/[^\w\-]+/g,'') );
      h.id = id; return `<a href="#${id}">${h.textContent}</a>`;
    }).join('');
    const io = new IntersectionObserver((entries)=>{
      entries.forEach(en=>{
        if(en.isIntersecting){
          const id = en.target.id;
          $$('#toc a').forEach(a=>a.classList.toggle('active', a.getAttribute('href')==='#'+id));
        }
      });
    }, {rootMargin:'-40% 0px -55% 0px', threshold:0});
    headers.forEach(h=>io.observe(h));
  }
  // copy buttons
  $$('.prose pre code').forEach(code=>{
    const btn = document.createElement('button');
    btn.className = 'btn copy-btn'; btn.textContent='Copy';
    btn.addEventListener('click', ()=>{
      navigator.clipboard.writeText(code.textContent);
      btn.textContent='Copied!'; setTimeout(()=>btn.textContent='Copy', 1200);
    });
    code.parentElement.insertAdjacentElement('beforebegin', btn);
  });
  // simple progress by scroll
  const slug = document.body.dataset.slug;
  window.addEventListener('scroll', ()=>{
    const docH = document.documentElement.scrollHeight - innerHeight;
    const progress = Math.round((scrollY / Math.max(1,docH))*100);
    localStorage.setItem('progress:'+slug, String(progress));
  });
  const prog = localStorage.getItem('progress:'+slug);
  if(prog) $('#progressBadge')?.insertAdjacentHTML('beforeend', ` <span class="badge">${prog}%</span>`);
}

document.addEventListener('DOMContentLoaded', ()=>{
  if($('#grid')) bootPage();
  if($('#toc')) bootGuide();
});
