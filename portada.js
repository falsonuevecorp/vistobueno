(()=>{
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{rootMargin:'0px 0px -8% 0px'});
  document.querySelectorAll('.rv').forEach(el=>io.observe(el));
  document.getElementById('search').addEventListener('submit',e=>{e.preventDefault();location.href='app/#/pedir'});
  // teléfono del inicio: apartado → terminado → pagado
  const S=[['Tu pago','Apartado hasta tu visto bueno','Dar el visto bueno',false],['Trabajo terminado','Mira las fotos y decide','Dar el visto bueno',false],['Visto bueno','Pagado a Jhonny ✓','✓ Visto bueno dado',true]];
  const $=id=>document.getElementById(id),dots=document.querySelectorAll('#heroPhone .steps-dots i');let k=0;
  const paint=()=>{const s=S[k];$('hpLabel').textContent=s[0];$('hpText').textContent=s[1];$('hpBtn').textContent=s[2];$('hpBtn').classList.toggle('ok',s[3]);$('hpState').style.background=s[3]?'#DCEB8E':'#F2F7DC';dots.forEach((d,i)=>d.classList.toggle('on',i<=k))};
  paint();if(!reduce)setInterval(()=>{k=(k+1)%S.length;paint()},2400);
  // así viaja tu dinero: el teléfono sigue el paso que estás leyendo
  const steps=[...document.querySelectorAll('.fstep')],scr=[...document.querySelectorAll('.scr')];
  const set=i=>{steps.forEach(s=>s.classList.toggle('on',+s.dataset.s===i));scr.forEach(s=>s.classList.toggle('on',+s.dataset.s===i))};
  const mobile=matchMedia('(max-width:900px)').matches;
  const so=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)set(+e.target.dataset.s)}),{rootMargin:mobile?'-76% 0px -16% 0px':'-45% 0px -45% 0px'});
  steps.forEach(s=>so.observe(s));
})();
