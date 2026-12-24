'use strict';
const $=id=>document.getElementById(id);
const icon=k=>`<svg class="ic" aria-hidden="true"><use href="/icons.svg#${k}"></use></svg>`;
const topicIcon={All:'layers',Influencers:'users',Places:'globe',Celebrities:'sparkles',Nature:'mountain',Travel:'plane',Cities:'building-2',Food:'utensils',Design:'palette',Wildlife:'paw-print',Tech:'cpu',Sports:'trophy'};
const covers={All:'',Influencers:'Influencers0',Places:'Places2',Food:'Food13',Celebrities:'Celebrities1',Travel:'Travel3',Nature:'Nature4',Cities:'Cities1',Wildlife:'Wildlife0',Sports:'Sports4',Design:'Design0',Tech:'Tech2'};
const pages={feed:['Home','house'],explore:['Explore','compass'],saved:['Saved','bookmark']};
const nick=name=>name.split(' ').filter(w=>w!=='&').slice(0,2).map(word=>word[0]).join('');
const colors=['#5b9494','#6345aa','#c17258','#b95d94','#5677b8','#926441','#40826b','#516498','#9b3aae','#c15468','#327993'];
let data,posts,page='feed',section='all',topic='All',order=[],list=[],focusKey,processing=Promise.resolve(),toastTimer;
let viewTimer,checkTimer;
const photo=p=>'/media/'+p.photo;
function labels(){
  document.querySelectorAll('[data-icon]').forEach(e=>e.outerHTML=icon(e.dataset.icon));
  $('nav').innerHTML=Object.entries(pages).map(([id,[name,ic]])=>`<a href="#${id}" data-page="${id}">${icon(ic)}${name}</a>`).join('');
  const curves=Array.from({length:34},(_,i)=>`<path d="M 0 ${85+i} C 80 ${135-i*4}, 83 ${-93+i*5}, 180 ${10+i*3}" />`).join('');
  $('wave').innerHTML=`<svg viewBox="0 0 160 125" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="glow"><stop stop-color="#8056f6" stop-opacity="0"/><stop offset="1" stop-color="#b38dff" stop-opacity=".68"/></linearGradient></defs><g stroke="url(#glow)" stroke-width=".85">${curves}</g></svg>`;
}
function setData(result){
  data=result;
  posts=Object.fromEntries(data.posts.map(p=>[p.id,p]));
}
function flash(message,undo){
  clearTimeout(toastTimer);
  $('toast').hidden=false;
  $('toast').textContent=message;
  if(undo){
    const button=document.createElement('button');
    button.textContent='Undo';
    button.onclick=()=>{$('toast').hidden=true;undo()};
    $('toast').append(button);
  }
  toastTimer=setTimeout(()=>$('toast').hidden=true,4200);
}
function chip(t,on,attr='topic'){
  if(attr==='topic'){
    const cover=posts[covers[t]];
    const art=cover?`<img src="${photo(cover)}" class="${cover.subject?'face':''}" alt="">`:icon('layers');
    return `<button class="category ${on?'selected':''}" data-topic="${t}" aria-pressed="${on}"><span>${art}</span>${t}</button>`;
  }
  return `<button class="chip ${on?'on':''}" aria-pressed="${on}" data-${attr}="${t}">${icon(topicIcon[t])}${t}</button>`;
}
function filters(){
  const query=$('search').value.trim().toLowerCase();
  return order.filter(id=>{
    const p=posts[id];
    if(topic!=='All'&&p.topic!==topic)return false;
    if(page==='saved'&&!p.flags.includes(section==='liked'?'like':'save'))return false;
    if(page==='feed'&&section==='following'&&!p.follows)return false;
    return !query||[p.title,p.topic,p.creator,p.caption,p.subject||'',...p.tags].join(' ').toLowerCase().includes(query);
  });
}
function tab(name,id){
  const active=section===id;
  return `<button class="${active?'active':''}" data-tab="${id}" aria-pressed="${active}">${name}</button>`;
}
function topBar(){
  for(const link of $('nav').children)link.classList.toggle('active',link.dataset.page===page);
  $('tabs').innerHTML=page==='feed'?tab('For you','all')+tab('Following','following'):
    page==='saved'?tab('Saved','all')+tab('Liked','liked'):'<h1>Explore</h1>';
  $('shuffle').hidden=page==='saved';
  const pos=$('filters').firstElementChild?.scrollLeft||0;
  $('filters').innerHTML='<div class="categories" aria-label="Filter topics">'+Object.keys(covers).map(k=>chip(k,k===topic)).join('')+'</div>';
  $('filters').firstElementChild.scrollLeft=topic==='All'?0:pos;
  document.title='ObsidianFeed · '+(page==='feed'?'For you':pages[page][0]);
}
function post(p){
  const liked=p.flags.includes('like'),saved=p.flags.includes('save');
  const age=p.age<24?p.age+'h':Math.floor(p.age/24)+'d';
  const color=colors[data.topics.indexOf(p.topic)];
  const avatar=`<div class="avatar" style="background:linear-gradient(145deg,${color}bb,${color} 60%,#27243f)">${nick(p.creator)}</div>`;
  return `<article class="post" id="p-${p.id}" data-key="${p.id}">
    <div class="byline">
      <div class="who">${avatar}<div><div class="name">${p.creator}</div><div class="meta">${p.topic} &nbsp;·&nbsp; ${age} ago</div></div></div>
      <button class="follow ${p.follows?'yes':''}" aria-pressed="${p.follows}" data-act="follow">${icon(p.follows?'check':'plus')}${p.follows?'Following':'Follow'}</button>
      <button class="more" data-act="more" aria-label="More options">${icon('ellipsis')}</button>
    </div>
    <button class="media ${p.subject?'portrait':''}" data-act="zoom" aria-label="View full photo"><img loading="lazy" src="${photo(p)}" alt="${p.title}"></button>
    <div class="details">
      <div class="actions">
        <button data-act="like" aria-pressed="${liked}" aria-label="Like" title="Like" class="${liked?'liked':''}">${icon('heart')}<span>${liked?'Liked':'Like'}</span></button>
        <button data-act="save" aria-pressed="${saved}" aria-label="Save" title="Save" class="${saved?'saved':''}">${icon('bookmark')}<span>${saved?'Saved':'Save'}</span></button>
        <button data-act="skip" aria-label="Skip" title="Skip and show fewer like this">${icon('skip-forward')}<span>Skip</span></button>
        <button data-act="why" class="why">${icon('sparkles')}Why this post?</button>
      </div>
      <h3>${p.title}</h3><p class="caption">${p.caption}</p>
      <div class="topics">${p.tags.slice(0,3).map(t=>`<button data-search="${t}">#${t}</button>`).join('')}</div>
      ${p.credit?`<div class="credit">Photo by <a target="_blank" rel="noopener noreferrer" href="${p.credit.source}">${p.credit.author}</a> · <a target="_blank" rel="noopener noreferrer" href="${p.credit.url}">${p.credit.license}</a></div>`:''}
    </div>
  </article>`;
}
function thumbnail(p,small){
  return `<button class="${small?'queued':'thumb'}" data-go="${p.id}"><img class="${p.subject?'face':''}" loading="lazy" src="${photo(p)}" alt=""><span><b>${p.title}</b><small class="muted">${small?p.topic:p.creator}</small></span></button>`;
}
function slider(input){
  input.style.setProperty('--level',input.value+'%');
  const percent=input.id==='discovery'?'percent':'tunePercent';
  $(percent).textContent=input.value+'%';
}
function sidebar(){
  const d=data.discovery;
  $('discovery').value=d;slider($('discovery'));
  $('mode').textContent=d<25?'Focused on your interests':d<65?'Balanced recommendations':'Exploring new topics';
  $('signals').textContent=data.signals===0?'View your taste profile':data.signals+' signal'+(data.signals===1?'':'s')+' learned';
  queue();
}
function queue(){
  const idx=list.indexOf(focusKey);
  const upcoming=page==='feed'?list.slice(idx+1,idx+5):[];
  const related=upcoming.length>0?upcoming:data.order.filter(id=>!list.includes(id)).slice(0,4);
  $('queueTitle').textContent=upcoming.length?'Up next':'Recommended';
  $('queue').innerHTML=(related.length?related:data.order.slice(0,4)).map(id=>thumbnail(posts[id],true)).join('');
  if(!data.order.length)$('queue').textContent='No posts available';
}
function draw({anchor,replace=false,home=false}={}){
  const y=anchor?$('p-'+anchor)?.getBoundingClientRect().top:null;
  list=filters();
  const container=$('posts');
  if(!list.length){
    const library=page==='saved',following=page==='feed'&&section==='following';
    const msg=topic!=='All'||$('search').value?'No matches found. Try another topic or clear the search.':
      library?'Tap '+(section==='liked'?'Like':'Save')+' on a post to see it here.':
      following?'Follow a channel to see its photos here.':'Restore hidden posts in your profile.';
    container.innerHTML=`<div class="empty">${icon('layers')}<p>${msg}</p><button class="primary" data-back>Back to feed</button></div>`;
  }else if(page==='explore'){
    container.innerHTML='<div class="grid">'+list.map(k=>thumbnail(posts[k],false)).join('')+'</div>';
  }else{
    // Keep the same DOM nodes for viewed photos so feedback never jumps the viewport.
    const old=new Map([...container.querySelectorAll('article')].map(e=>[e.dataset.key,e]));
    const fragment=document.createDocumentFragment();
    for(const k of list){
      let item=old.get(k);
      if(!item||replace||item.dataset.state!==statusFor(k)){
        const tmp=document.createElement('div');tmp.innerHTML=post(posts[k]);
        item=tmp.firstElementChild;
        item.dataset.state=statusFor(k);
      }
      fragment.appendChild(item);
    }
    container.replaceChildren(fragment);
  }
  if(home)window.scrollTo(0,0);
  else if(y!=null&&$('p-'+anchor))window.scrollBy(0,$('p-'+anchor).getBoundingClientRect().top-y);
  focusKey=null;
  sidebar();detect();
}
function statusFor(k){
  const p=posts[k];return [p.follows,p.flags.includes('like'),p.flags.includes('save')].join();
}
function detect(){
  clearTimeout(viewTimer);
  if(page==='explore'||document.hidden||$('dialog').open)return;
  let best,area=0;
  for(const card of $('posts').querySelectorAll('article')){
    const rect=card.querySelector('.media').getBoundingClientRect();
    const pixels=Math.min(innerHeight-(innerWidth<=720?60:0),rect.bottom)-Math.max(75,rect.top);
    if(pixels>area&&pixels>rect.height*.52){area=pixels;best=card.dataset.key}
  }
  focusKey=best;queue();
  if(best&&!posts[best].flags.some(f=>['view','skip','hide'].includes(f))){
    viewTimer=setTimeout(()=>{
      if(!document.hidden&&!$('dialog').open&&focusKey===best)action('view',best,true);
    },8000);
  }
}
function scrollCheck(){
  clearTimeout(viewTimer);clearTimeout(checkTimer);checkTimer=setTimeout(detect,130);
}
function navigate(dest,tabId='all',pin=null,keepSearch=false){
  page=dest;section=tabId;topic='All';
  history.replaceState(null,'','#'+dest);
  if(!keepSearch)$('search').value='';
  order=[...data.order];
  if(pin)order=[pin,...order.filter(k=>k!==pin)];
  topBar();draw({home:true});
}
function update(payload,options={}){
  processing=processing.then(async()=>{
    const response=await fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    if(!response.ok)throw Error('Action failed');
    const key=payload.id;
    const index=order.indexOf(key);
    const frozen=index===-1?[]:order.slice(0,index+(options.move?0:1));
    setData(await response.json());
    const keep=frozen.filter(id=>data.order.includes(id));
    order=[...keep,...data.order.filter(k=>!keep.includes(k))];
    if(options.move&&order.includes(key))order=[...order.filter(k=>k!==key),key];
    if(payload.action==='reset')navigate('feed');
    else draw({anchor:key,home:options.home});
    if(options.message)flash(options.message,options.undo);
  }).catch(()=>flash('Could not update. Check the local server.'));
  return processing;
}
function action(kind,id,enabled){
  const p=posts[id];
  const move=enabled&&(kind==='skip'||kind==='hide');
  const message={skip:'Skipped · fewer like this',hide:'Post hidden',save:enabled?'Saved to your collection':'Removed from saved',follow:enabled?'Following '+p.creator:'Unfollowed '+p.creator}[kind];
  return update({id,action:kind,enabled},{move,message,undo:move?()=>update({action:kind,id,enabled:false},{home:true}):null});
}
function modal(html,photo=false){
  clearTimeout(viewTimer);
  $('content').innerHTML=html;
  $('dialog').classList.toggle('photo',photo);
  $('dialog').showModal();
  $('dialog').scrollTop=0;
}
function closeModal(){$('dialog').close()}
function stat(label,v){
  return `<div class="stat"><span>${label}</span><b class="${v<0?'neg':''}">${v>0?'+':''}${v.toFixed(2)}</b></div>`;
}
function why(p){
  const parts=Object.entries(p.signals).sort((a,b)=>b[1]-a[1]);
  const matched=parts.find(([k,v])=>['Topic interest','Similar posts','Following','Shared tastes'].includes(k)&&v>3);
  const description=matched?({'Topic interest':'You have shown interest in '+p.topic+'.','Following':'You follow '+p.creator+'.','Similar posts':'This shares tags or a channel with posts you enjoyed.','Shared tastes':'Simulated viewers liked this alongside your favourites.'})[matched[0]]:'An editorial pick for your discovery mix.';
  modal(`<h2>Why this post?</h2><p><b>${p.title}</b><br>${description}</p>`+
    parts.map(([label,value])=>stat(label,value)).join('')+
    `<div class="stat"><strong>Ranking score</strong><strong>${p.score.toFixed(2)} points</strong></div><p>Current model rank #${p.rank} of ${data.order.length}. Scores are points, not probabilities. Your current card stays in place as the next posts change.</p>
    <button class="secondary" id="adjust">${icon('sliders-horizontal')}Tune feed</button>`);
  $('adjust').onclick=tune;
}
function tune(){
  const picked=new Set(data.boosts);
  modal(`<h2>Tune your feed</h2><p>Choose topics to boost alongside your learned interests.</p><div class="chips">${data.topics.map(t=>chip(t,picked.has(t),'boost')).join('')}</div>
    <div class="slider-title"><label for="range">Discovery</label><strong id="tunePercent"></strong></div>
    <input type="range" id="range" min="0" max="100" step="5" value="${data.discovery}">
    <div class="scale"><span>Familiar</span><span>New topics</span></div>
    <div class="split"><button id="clearBoost">Clear boosts</button><button class="primary" id="apply">Apply changes</button></div>`);
  slider($('range'));$('range').oninput=e=>slider(e.target);
  const paint=()=>document.querySelectorAll('[data-boost]').forEach(b=>{
    const on=picked.has(b.dataset.boost);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);
  });
  document.querySelectorAll('[data-boost]').forEach(b=>b.onclick=()=>{
    const k=b.dataset.boost;
    if(picked.has(k))picked.delete(k);else picked.add(k);paint();
  });
  $('clearBoost').onclick=()=>{picked.clear();paint()};
  $('apply').onclick=()=>{
    closeModal();update({action:'tune',boosts:[...picked],discovery:Number($('range').value)},{home:true,message:'Feed preferences updated'});
  };
}
function profile(){
  const sorted=Object.entries(data.interests).filter(([,v])=>v!==0).sort((a,b)=>b[1]-a[1]);
  const hidden=data.posts.filter(p=>p.flags.includes('hide'));
  modal(`<h2>Your taste profile</h2><p>Local profile · ${data.signals} active signals · ${data.following.length} following</p>`+
    (sorted.length?sorted.map(([t,v])=>stat(t,v)).join(''):'<p>Like or save a photo to start shaping your feed.</p>')+
    '<p>Positive scores favour a topic. Skips and hides lower its score. All signals stay on this computer.</p>'+
    hidden.map(p=>`<div class="stat">${p.title}<button data-restore="${p.id}" class="subtle">Restore</button></div>`).join('')+
    '<button class="menu" id="adjust">'+icon('sliders-horizontal')+'Tune interests</button><button class="menu" id="learn">'+icon('info')+'How it works</button><button class="menu danger" id="reset">'+icon('rotate-ccw')+'Reset local profile</button>');
  $('adjust').onclick=tune;$('learn').onclick=about;
  document.querySelectorAll('[data-restore]').forEach(b=>b.onclick=()=>{closeModal();action('hide',b.dataset.restore,false)});
  $('reset').onclick=()=>{
    modal('<h2>Reset local profile?</h2><p>Delete your likes, saves, follows, hidden posts and preferences from this device. This cannot be undone.</p><div class="split"><button id="cancel">Cancel</button><button class="primary" id="confirm">Reset profile</button></div>');
    $('cancel').onclick=closeModal;
    $('confirm').onclick=()=>{closeModal();update({action:'reset'},{message:'Profile reset'})};
  };
}
function about(){
  modal('<h2>How it works</h2><p>ObsidianFeed is an independent offline demo. It ranks '+data.posts.length+' photos using your activity and topic preferences. Channels, post ages, editorial scores and 360 comparison viewers are simulated. Portraits are editorial features. The people shown did not post or endorse these cards.</p><h3>What changes your feed?</h3><p>Saving gives the strongest positive signal, followed by liking. Viewing a photo for eight uninterrupted seconds adds a small signal once. Skipping moves it down. Hiding excludes it.</p><h3>Why the variety?</h3><p>Discovery rewards less familiar topics and reduces repetition. Refresh shuffles the mix. You can inspect score contributions on each post or reset everything in your profile. The browser never signs in to Instagram.</p>');
}
function menu(p){
  modal(`<h2>${p.creator}</h2><p>${p.title}</p><button class="menu" id="explain">${icon('sparkles')}Why this post?</button><button class="menu" id="hide">${icon('eye-off')}Hide this post</button><button class="menu" id="channel">${icon('search')}View channel</button>`);
  $('explain').onclick=()=>why(p);
  $('hide').onclick=()=>{closeModal();action('hide',p.id,true)};
  $('channel').onclick=()=>{closeModal();search(p.creator)};
}
function search(term){
  $('search').value=term;
  navigate('explore','all',null,true);
}
function events(){
  $('posts').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-back'))return navigate('feed');
    if(b.dataset.go)return navigate('feed','all',b.dataset.go);
    if(b.dataset.search)return search(b.dataset.search);
    const p=posts[b.closest('article').dataset.key],k=b.dataset.act;
    if(k==='why')return why(p);
    if(k==='more')return menu(p);
    if(k==='zoom')return modal(`<img src="${photo(p)}" alt="${p.title}">`,true);
    action(k,p.id,k==='follow'?!p.follows:k==='skip'||!p.flags.includes(k));
  };
  $('queue').onclick=e=>{const b=e.target.closest('[data-go]');if(b)navigate('feed','all',b.dataset.go)};
  $('tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(b)navigate(page,b.dataset.tab)};
  $('nav').onclick=e=>{const b=e.target.closest('a');if(b){e.preventDefault();navigate(b.dataset.page)}};
  document.querySelector('.brand').onclick=e=>{e.preventDefault();navigate('feed')};
  $('filters').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    topic=b.dataset.topic;topBar();draw({home:true});
    $('filters').querySelector('.selected').scrollIntoView({block:'nearest',inline:'nearest'});
  };
  $('search').oninput=e=>search(e.target.value);
  $('shuffle').onclick=()=>update({action:'shuffle'},{home:true,message:'Feed refreshed'});
  $('see').onclick=()=>navigate('explore');
  $('discovery').oninput=e=>slider(e.target);
  $('discovery').onchange=e=>update({action:'tune',boosts:data.boosts,discovery:Number(e.target.value)},{home:true});
  $('about').onclick=about;
  $('tune').onclick=tune;
  $('profile').onclick=$('insights').onclick=profile;
  $('close').onclick=closeModal;
  $('dialog').onclose=detect;
  $('dialog').onclick=e=>{if(e.target===$('dialog'))closeModal()};
  window.addEventListener('scroll',scrollCheck,{passive:true});
  document.addEventListener('visibilitychange',detect);
}
async function start(){
  $('filters').addEventListener('wheel',e=>{
    const rail=$('filters').firstElementChild;
    if(rail && Math.abs(e.deltaY)>Math.abs(e.deltaX)){
      const pos=rail.scrollLeft;
      rail.scrollLeft+=e.deltaY;
      if(pos!==rail.scrollLeft)e.preventDefault();
    }
  },{passive:false});
  const searchSize=matchMedia("(max-width: 540px)");
  const resize=()=>{$("search").placeholder=searchSize.matches?"Search":"Search posts"};
  resize();searchSize.addEventListener("change",resize);
  labels();
  try{
    const res=await fetch('/api/feed');
    if(!res.ok)throw Error('Server unavailable');
    setData(await res.json());
    events();
    const hash=location.hash.slice(1);
    navigate(Object.hasOwn(pages,hash)?hash:'feed');
  }catch(err){
    $('posts').innerHTML='<div class="empty">Start the local server and reload this page.</div>';
    console.error(err);
  }
}
start();

// Keep the interface usable with system fonts if a local font cannot be loaded.
if(window.FontFace){
  fetch('/jakarta.woff2').then(r=>r.arrayBuffer())
    .then(bytes=>new FontFace('Jakarta',bytes,{weight:'200 800'}).load())
    .then(face=>document.fonts.add(face)).catch(()=>{});
}
