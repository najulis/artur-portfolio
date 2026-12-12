import {caseStudies} from './project-data.js';
import {videoSources} from './video-sources.js?v=5';
import {videoMarkup, initVideoPlayers} from './video-player.js?v=5';
const originalProjects=[
 {id:'walk15',title:'Walk15',type:'Branding | Illustration | Ads | UX/UI | Animation',cover:'1a021.webp',crop:[116.27,116.11,-8.71,-6.38],groups:['Illustration','Motion & video','Branding','Social media']},
 {id:'skinija',title:'Skinija',type:'Campaigns | Social media | Animation',cover:'458f0.webp',groups:['Motion & video','Social media']},
 {id:'heart-warmers',title:'Heart Warmers',type:'Illustration',cover:'6b50c.webp',crop:[156.11,181.35,-26.4,-38.13],groups:['Illustration']},
 {id:'flower-town',title:'Flower Town',type:'Posters',cover:'96dc0.webp',crop:[100,251.14,0,-79.64],groups:['Illustration']},
 {id:'brandbook-peeks',title:'Brandbook peeks',type:'',cover:'72551.webp',groups:['Branding']},
 {id:'social-media-style',title:'Social media style',type:'',cover:'cb5cd.webp',groups:['Social media']},
 {id:'logofolio',title:'Logofolio',type:'',cover:'cd1b2.webp',groups:['Branding']},
 {id:'breadtopia',title:'Breadtopia',type:'Illustration',cover:'08125.webp',crop:[113.07,112.99,-6.6,-6.49],groups:['Illustration']},
 {id:'rovaltra',title:'Rovaltra',type:'Video editing',cover:'4e7f0.webp',groups:['Motion & video']},
 {id:'fish-packaging',title:'Fish packaging',type:'Packaging',cover:'6bc8c.webp',crop:[172.02,213.25,-32.41,-19.66],groups:['Branding']},
 {id:'lauksva',title:'Lauksva',type:'Reels',cover:'1b76d.webp',groups:['Motion & video','Social media']},
 {id:'viriesg',title:'VIRIesg',type:'Motion graphics video',cover:'d8306.webp',crop:[143.2,123.94,-21.54,-11.88],groups:['Motion & video']},
 {id:'outside-the-box',title:"Can't think outside of the box?",type:'Posters',cover:'27d3d.webp',crop:[104.98,100.31,-4.99,-.05],groups:[]}
];
const privateView=location.pathname.startsWith('/admin/preview/');
const canvas=privateView && window.parent!==window && new URLSearchParams(location.search).has('canvas') && typeof parent.canvasContent==='function';
let content;
if(canvas) content=parent.canvasContent();
else try {
 const response = await fetch('./portfolio-content.json', {cache:'no-cache'});
 if (!response.ok) throw new Error('Content unavailable');
 content = await response.json();
 if (!Array.isArray(content.projects)) throw new Error('Invalid content');
} catch {
 content = {projects:originalProjects};
}
function applyDesign(page='home'){
 if(canvas||!content.siteDesign)return;
 PortfolioDesign.apply(document,content.siteDesign,page,projects,privateView);
}
const projects=content.projects.filter(p=>p.visible!==false);
const byId=Object.fromEntries(projects.map(p=>[p.id,p]));
const filters=['All','Illustration','Motion & video','Branding','Social media'];
const originalFilterOrders={'Illustration':['walk15','heart-warmers','flower-town','breadtopia'],'Motion & video':['walk15','skinija','rovaltra','lauksva','viriesg'],'Branding':['walk15','brandbook-peeks','logofolio','fish-packaging'],'Social media':['walk15','skinija','social-media-style','lauksva']};
const filterOrders=Object.fromEntries(
 filters.slice(1).map(f=>[
  f,
  projects.filter(p=>p.groups.includes(f)).map(p=>p.id)
 ])
);
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cropStyle=c=>c?'--iw:'+c[0]+'%;--ih:'+c[1]+'%;--ix:'+c[2]+'%;--iy:'+c[3]+'%':'';
const asset=file=>privateView&&/^\/admin\/media-file\.php\?id=[a-f0-9]{32}$/.test(file)?file:'assets/'+file;
const main=document.getElementById('main');
const card=(p,showType=true)=>`<a class="card" data-studio-key="card-${escapeHTML(p.id)}" draggable="false" href="?project=${encodeURIComponent(p.id)}"><div class="cover ${p.crop?'crop':''}" style="${cropStyle(p.crop)}"><img draggable="false" src="${asset(p.cover)}" alt="${escapeHTML(p.title)}" loading="lazy" decoding="async"></div><div class="meta"><h3 class="card-title">${escapeHTML(p.title)}</h3>${showType&&p.type?`<span class="category">${escapeHTML(p.type)}</span>`:''}</div></a>`;
const section=(heading,items,large=false,filtered=false)=>`<section class="work-section" data-studio-key="section-${escapeHTML(heading)}"><h2>${escapeHTML(heading)}</h2><div class="grid ${large?'large':''} ${filtered?'filtered':''}">${items.map(p=>card(p)).join('')}</div></section>`;
function footer(project=false){return `<footer data-studio-key="contact" class="contact ${project?'project-footer':''}" id="contact"><div class="contact-title"><h2>Let’s create something</h2></div><div class="contact-details"><a href="tel:+37060765775">+370 607 65775</a><a href="mailto:arturmironiuk27@gmail.com">arturmironiuk27@gmail.com</a></div><div class="bottom"><span>© 2026 Artur Mironiuk</span><a href="#top">Back to top ↑</a></div></footer>`;}
const homepage=content.homepage||{};
const homeText=(key,fallback)=>escapeHTML(typeof homepage[key]==='string'?homepage[key]:fallback);
const homeSections=[{id:'selected',title:'Selected work',columns:2},{id:'collections',title:'Collections',columns:3},{id:'more',title:'More work',columns:3}];
function home(){main.innerHTML=`<section data-studio-key="hero" class="hero"><div class="hero-title-wrap"><h1>${homeText("title","Artur Mironiuk")}</h1></div><div class="hero-row"><p class="intro">${homeText("intro","Illustration, brand identity, social media and animation.")}</p><a class="button" href="#contact">Contact me →</a></div></section><section data-studio-key="work" class="work" id="work"><div class="filters" role="group" aria-label="Filter projects">${filters.map(f=>`<button class="filter" type="button" data-filter="${escapeHTML(f)}" aria-pressed="false">${escapeHTML(f)}</button>`).join('')}</div><div id="work-results" class="work-results" aria-live="polite"></div></section><section data-studio-key="about" class="about" id="about"><div class="portrait-wrap"><div class="portrait"><img draggable="false" src="assets/c744e.webp" alt="Artur Mironiuk outdoors" loading="lazy"></div></div><div class="about-content"><h2>${homeText("aboutTitle","Who am I?")}</h2><div class="tags"><span class="tag">Embracing averageness</span><span class="tag">Empath</span><span class="tag">Professional tone</span><span class="tag">Silly</span></div><div class="bio"><p>Hi! I'm a motion graphic designer, or, as I like to call it, an empathy designer! I love creating work that makes you feel something, and hopefully something positive.</p><p>I have 7 years of experience in this field and especially enjoy creating original illustrations, but I can handle almost anything you need (except complex 3D visuals).</p><p>I always encourage everyone to leave overthinking behind and stay open to unexpected design outcomes. I'm also a team player who always looks for a compromise.</p></div><a class="button cv-button" href="Artur-Mironiuk-CV-EN.pdf" target="_blank" rel="noopener noreferrer">View CV →</a></div></section>${footer()}`;
const buttons=[...document.querySelectorAll('.filter')],results=document.querySelector('#work-results');
let selectedFilter=null;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const filterMarkup=filter=>filter==='All'?(Array.isArray(homepage.sections)?homepage.sections:homeSections).filter(x=>homeSections.some(d=>d.id===x.id)).map(x=>section(x.title||homeSections.find(d=>d.id===x.id).title,projects.filter((p,i)=>(p.section||(i<4?'selected':i<7?'collections':'more'))===x.id),Number(x.columns)===2)).join(''):section(filter,filterOrders[filter].map(id=>byId[id]),true,true);
function update(filter){
 if(!filters.includes(filter))filter='All';
 selectedFilter=filter;
 buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));
 results.innerHTML=filterMarkup(filter);
 applyDesign();
}
function changeFilter(filter){
 if(!filters.includes(filter))filter='All';
 if(filter===selectedFilter)return;
 if(reducedMotion.matches||!Element.prototype.animate){update(filter);return;}
 // FLIP: keep the actual artwork nodes for shared projects, and animate
 // their movement/size instead of fading the entire page to its background.
 const previous=new Map([...results.querySelectorAll('.card')].map(card=>[
  card.getAttribute('href'),{card,rect:card.getBoundingClientRect()}
 ]));
 const template=document.createElement('template');
 template.innerHTML=filterMarkup(filter);
 for(const next of template.content.querySelectorAll('.card')){
  const old=previous.get(next.getAttribute('href'));
  if(old){old.card.getAnimations().forEach(a=>a.cancel());next.replaceWith(old.card);}
 }
 selectedFilter=filter;
 buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));
 results.replaceChildren(template.content);
 applyDesign();
 for(const card of results.querySelectorAll('.card')){
  const old=previous.get(card.getAttribute('href'));
  const r=card.getBoundingClientRect();
  if(old&&r.width&&r.height){
   const dx=old.rect.left-r.left,dy=old.rect.top-r.top;
   const sx=old.rect.width/r.width,sy=old.rect.height/r.height;
   if(Math.abs(dx)+Math.abs(dy)>1||Math.abs(sx-1)+Math.abs(sy-1)>.01){
    // Animate small local shifts only; large grid changes settle into place
    // without cards crossing over one another or stretching their artwork.
    const nearby=Math.abs(dx)<64&&Math.abs(dy)<64&&Math.abs(sx-1)<.12&&Math.abs(sy-1)<.12;
    card.animate([{transform:nearby?`translate(${dx}px,${dy}px) scale(${sx},${sy})`:'translateY(6px) scale(.99)'},{transform:'none'}],
     {duration:270,easing:'cubic-bezier(.22,.8,.25,1)'});
   }
  }else{
   card.animate([{transform:'translateY(8px) scale(.99)'},{transform:'none'}],
    {duration:230,easing:'cubic-bezier(.22,.8,.25,1)'});
  }
 }
}
const input=new URLSearchParams(location.search).get('filter')||'All';update(input);buttons.forEach(b=>b.addEventListener('click',()=>{changeFilter(b.dataset.filter);const url=new URL(location.href);if(b.dataset.filter==='All')url.searchParams.delete('filter');else url.searchParams.set('filter',b.dataset.filter);history.replaceState(null,'',url);}));
}
const mobileLayout=matchMedia('(max-width: 700px)');
const percent=(n,w)=>100*n/w;
const imageTag=(a,p)=>`<img draggable="false" src="${asset(a.file)}" alt="${escapeHTML(a.alt==='Project artwork'?p.title+' artwork':a.alt)}" loading="lazy" decoding="async">`;
function gallery(p,d){
  const u=n=>percent(n,d.width)+'cqw';
  return d.blocks.map(b=>{
    const gap='margin-top:'+u(b.gap);
    if(b.heading) return `<h2 class="gallery-heading" style="${gap};--heading-size:${u(b.font)};--heading-height:${u(b.h)}">${escapeHTML(b.heading)}</h2>`;
    return `<div class="fig-row" style="${gap};aspect-ratio:${d.width}/${b.h}">${b.media.map(a=>{
      const isBadges=p.id==='walk15'&&a.video==='badges3.mp4';
      const style=`left:${percent(a.x,d.width)}%;top:${percent(a.y,b.h)}%;width:${percent(a.w,d.width)}%;height:${percent(a.h,b.h)}%;border-radius:${isBadges?0:(a.radius||4)}px;${cropStyle(a.crop)}`;
      const source=a.video&&videoSources[a.video];
      const contents=source?videoMarkup({source,poster:asset(a.file),title:a.video}):imageTag(a,p)+(a.video?`<span class="video-still" title="Original video file not included in the Figma export">Video still</span>`:'');
      const zoomAttrs=source?'':` tabindex="0" role="button" aria-label="View ${escapeHTML(a.alt||p.title+' artwork')} full screen"`;
      return `<div class="gallery-media fig-media ${a.crop?'crop':''} ${source?'':'is-zoomable'}${isBadges?' badges-video':''}" style="${style}"${zoomAttrs}>${contents}</div>`;
    }).join('')}</div>`;
  }).join('')+`<div aria-hidden="true" style="height:${u(d.bottom)}"></div>`;
}
function initImageLightbox(root){
 const dialog=root.querySelector('.image-lightbox');
 if(!dialog)return;
 const enlarged=dialog.querySelector('img');
 const close=dialog.querySelector('.lightbox-close');
 const prev=dialog.querySelector('.lightbox-prev');
 const next=dialog.querySelector('.lightbox-next');
 const status=dialog.querySelector('.lightbox-status');
 const media=[...root.querySelectorAll('.fig-media.is-zoomable')].filter(el=>el.querySelector('img'));
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 let index=0, opener=null, closing=false, generation=0;
 function show(i,direction=0){
  index=(i+media.length)%media.length;
  const original=media[index].querySelector('img');
  const src=original.currentSrc||original.src;
  enlarged.alt=original.alt;
  status.textContent=`Image ${index+1} of ${media.length}`;
  if(enlarged.src!==src)enlarged.src=src;
  enlarged.getAnimations?.().forEach(a=>a.cancel());
  if(!motion.matches&&enlarged.animate){
   enlarged.animate(direction?[
    {transform:`translateX(${direction*14}px) scale(.985)`,opacity:.7},
    {transform:'none',opacity:1}
   ]:[{transform:'scale(.90)',opacity:.6},{transform:'scale(1)',opacity:1}],
   {duration:direction?210:300,easing:'cubic-bezier(.2,.8,.2,1)'});
  }
  // Warm only the two neighboring images for responsive arrow navigation.
  if(media.length>1)for(const offset of [-1,1]){
   const neighbor=media[(index+offset+media.length)%media.length].querySelector('img');
   if(neighbor){const preload=new Image();preload.src=neighbor.currentSrc||neighbor.src;}
  }
 }
 function open(i){
  if(closing)return;
  opener=media[i];
  prev.hidden=next.hidden=media.length<2;
  if(!dialog.open){dialog.showModal();document.documentElement.classList.add('lightbox-open');}
  show(i);
  close.focus({preventScroll:true});
 }
 function dismiss(){
  if(!dialog.open||closing)return;
  closing=true;
  const id=++generation;
  if(motion.matches||!enlarged.animate){dialog.close();return;}
  enlarged.getAnimations().forEach(a=>a.cancel());
  const anim=enlarged.animate([{transform:'scale(1)',opacity:1},{transform:'scale(.94)',opacity:0}],{duration:170,easing:'ease-in',fill:'forwards'});
  dialog.classList.add('is-closing');
  anim.finished.catch(()=>{}).then(()=>{if(id===generation&&dialog.open)dialog.close();});
 }
 media.forEach((item,i)=>{
  item.addEventListener('click',()=>open(i));
  item.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(i);}});
 });
 prev.addEventListener('click',()=>{if(!closing)show(index-1,-1);});
 next.addEventListener('click',()=>{if(!closing)show(index+1,1);});
 close.addEventListener('click',dismiss);
 dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
 dialog.addEventListener('keydown',e=>{
  if(closing||media.length<2)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();const step=e.key==='ArrowLeft'?-1:1;show(index+step,step);}
 });
 dialog.addEventListener('click',e=>{if(e.target===dialog||e.target.classList.contains('lightbox-stage'))dismiss();});
 dialog.addEventListener('close',()=>{
  generation++;closing=false;
  dialog.classList.remove('is-closing');
  document.documentElement.classList.remove('lightbox-open');
  enlarged.getAnimations?.().forEach(a=>a.cancel());
  enlarged.removeAttribute('src');
  opener?.focus({preventScroll:true});
 });
}
function project(p){
 document.documentElement.classList.remove('lightbox-open');
 document.title=p.title+' — Artur Mironiuk';
 const layout=mobileLayout.matches?'mobile':'desktop';
 const study=Object.hasOwn(caseStudies,p.id)?caseStudies[p.id]:null;
 const d=study?.[layout]||{titleSize:72,paras:[],blocks:[],width:1280,bottom:0,related:projects.filter(q=>q.id!==p.id).slice(0,3).map(q=>q.id)};
 const related=d.related.map(id=>byId[id]).filter(Boolean);
 const description=(typeof p.description==='string' && p.description!==p.originalDescription)?[p.description]:d.paras;
 const paragraphs=description.flatMap(t=>t.split(/\n\s*\n/)).filter(Boolean);
 main.innerHTML=`<article><header class="project-hero"><a class="back" href="index.html#work" aria-label="Back to work">←</a><h1 style="--project-size:${d.titleSize}px">${escapeHTML(p.title)}</h1>${paragraphs.length?`<div class="project-info">${paragraphs.map(t=>`<p>${p.id==='walk15'?escapeHTML(t).replace('Download it here!','<a href="http://onelink.to/walk15app" target="_blank" rel="noopener noreferrer" class="project-download-link">Download it here!</a>'):escapeHTML(t)}</p>`).join('')}</div>`:''}</header><div class="gallery" data-studio-key="gallery"><div class="fig-gallery" data-studio-key="artwork-${layout}">${study?gallery(p,d):''}</div></div></article><section data-studio-key="related" class="related"><h2>More projects</h2><div class="grid">${related.map(q=>card(q)).join('')}</div><a class="button" href="index.html#work">← Back to main page</a></section>${footer(true)}<dialog class="image-lightbox" aria-label="Full-screen artwork"><button type="button" class="lightbox-control lightbox-close" aria-label="Close full-screen image"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button><button type="button" class="lightbox-control lightbox-prev" aria-label="Previous image"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 4-8 8 8 8"/></svg></button><div class="lightbox-stage"><img draggable="false" alt=""></div><button type="button" class="lightbox-control lightbox-next" aria-label="Next image"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 8 8-8 8"/></svg></button><span class="lightbox-status" aria-live="polite"></span></dialog>`;
 applyDesign(p.id);
 initVideoPlayers(main);
 initImageLightbox(main);
}
const requested=new URLSearchParams(location.search).get('project');
const active=(canvas?content.projects:projects).find(p=>p.id===requested);
if(active){project(active);mobileLayout.addEventListener('change',()=>project(active));}else home();
const menu=document.querySelector('.menu-toggle'), nav=document.querySelector('#navigation');
function closeMenu(){menu.setAttribute('aria-expanded','false');nav.classList.remove('open')}
menu.addEventListener('click',()=>{const open=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',String(open));nav.classList.toggle('open',open)});
nav.addEventListener('click',e=>{if(e.target.closest('a'))closeMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu()});
if(location.hash){requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView());}

// A live-site visit launched by an administrator can jump directly to the
// current page in Studio. Ordinary visitors make no CMS requests.
async function enableEditShortcut(){
 const flag='portfolio-studio-visit';
 if(!new URLSearchParams(location.search).has('studio')&&!sessionStorage.getItem(flag))return;
 const check=await fetch('/admin/design/access.php',{cache:'no-store'});
 if(check.status!==204){sessionStorage.removeItem(flag);return}
 sessionStorage.setItem(flag,'1');
 const bar=document.createElement('div'),edit=document.createElement('a'),close=document.createElement('button');
 bar.className='edit-shortcut';
 edit.href='/admin/design/'+(active?'?project='+encodeURIComponent(active.id):'');
 edit.textContent='Edit this page';
 close.type='button';close.setAttribute('aria-label','Hide editing shortcut');close.textContent='×';
 close.onclick=()=>{sessionStorage.removeItem(flag);bar.remove();const url=new URL(location.href);url.searchParams.delete('studio');history.replaceState(null,'',url)};
 bar.append(edit,close);document.body.append(bar);
}
if(!privateView)enableEditShortcut().catch(()=>{});
if(privateView&&!canvas)document.addEventListener('click',event=>{
 const link=event.target.closest('a[href^="#"]');
 if(!link)return;
 event.preventDefault();
 document.getElementById(link.getAttribute('href').slice(1))?.scrollIntoView();
});
