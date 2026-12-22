/* Responsive navigation and space for the actual height of the mobile preview dock. */
(()=>{
 'use strict';
 const nav=document.querySelector('.club-nav'),jump=document.getElementById('club-jump');
 if(nav&&jump){
  const links=[...nav.querySelectorAll('a[href^="#"]')],notification=document.getElementById('cn-count');
  for(const link of links){const opt=new Option(link.textContent.trim(),link.getAttribute('href'));jump.add(opt)}
  const update=()=>{const hash=location.hash||'#club-home';const current=hash.startsWith('#request-')?'#myrequests':hash;if([...jump.options].some(o=>o.value===current))jump.value=current;const opt=[...jump.options].find(o=>o.value==='#notifications');if(opt)opt.textContent='Notifications'+(notification&&!notification.hidden&&notification.textContent.trim()?' ('+notification.textContent.trim()+')':'')};
  jump.onchange=()=>{if(location.hash===jump.value)document.getElementById(jump.value.slice(1))?.scrollIntoView();else location.hash=jump.value};
  window.addEventListener('hashchange',update);if(notification)new MutationObserver(update).observe(notification,{attributes:true,childList:true,subtree:true,characterData:true});update();
  jump.parentElement.hidden=false;nav.classList.add('mobile-jump-ready');
 }
 const dock=document.querySelector('#preview-player-card,#preview-player,.preview-dock');
 if(!dock)return;
 const media=window.matchMedia('(max-width: 720px)');
 const resize=()=>document.documentElement.style.setProperty('--club-dock-height',media.matches&&dock.hasAttribute('data-mobile-active')?Math.ceil(dock.getBoundingClientRect().height)+'px':'0px');
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(dock);
 new MutationObserver(resize).observe(dock,{attributes:true,attributeFilter:['data-mobile-active','hidden']});
 window.addEventListener('resize',resize);resize();
})();
