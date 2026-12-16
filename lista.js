// Lista de espera del lanzamiento (12/01/2027). La clave es la pública de Supabase; la tabla solo se escribe por vb_lista_apuntar.
(()=>{
  const URL='https://iewmijudunqvettjjnfr.supabase.co/rest/v1/rpc/vb_lista_apuntar',KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imlld21panVkdW5xdmV0dGpqbmZyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyMzIxNzMsImV4cCI6MjExMTgwODE3M30.XSbZ738YXyDJJ2fDyt05OSdfDARtIBQc6UiWBvrR21o';
  const f=document.getElementById('lf'),err=document.getElementById('lfErr');if(!f)return;
  const ir=(s,d)=>{if(s)f.servicio.value=s;if(d)f.detalle.value=d;document.getElementById('lista').scrollIntoView({behavior:'smooth'});setTimeout(()=>f.nombre.focus({preventScroll:true}),500)};
  document.querySelectorAll('a[href="#lista"]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();ir(a.dataset.s)}));
  const q=document.getElementById('search');
  if(q)q.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();ir('',document.getElementById('q').value.trim())},true);
  const origen=(new URLSearchParams(location.search).get('utm_source')||'web').slice(0,40);
  f.addEventListener('submit',async e=>{
    e.preventDefault();err.textContent='';
    const d=Object.fromEntries(new FormData(f));
    if(!d.nombre.trim())return err.textContent='Escribe tu nombre.';
    if(d.tel.replace(/\D/g,'').length<11)return err.textContent='Escribe tu WhatsApp así: 0414 1234567.';
    if(!d.zona.trim())return err.textContent='Escribe tu zona.';
    if(!d.servicio)return err.textContent='Elige qué necesitas.';
    if(!f.acepto.checked)return err.textContent='Marca la casilla de tus datos para poder escribirte.';
    const b=f.querySelector('button');b.disabled=true;b.textContent='Guardando…';
    try{
      const r=await fetch(URL,{method:'POST',headers:{'Content-Type':'application/json',apikey:KEY,Authorization:'Bearer '+KEY},
        body:JSON.stringify({p_nombre:d.nombre,p_tel:d.tel,p_zona:d.zona,p_servicio:d.servicio,p_detalle:d.detalle,p_origen:origen})});
      if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error(j.message||'No se pudo guardar. Intenta de nuevo.')}
      const n=d.nombre.trim().split(' ')[0];
      f.className='lf ok';f.innerHTML='<div class="big">✓</div><b></b><p class="lead" style="margin:0">Ya tienes tu lugar: el 12 de enero te escribimos por WhatsApp antes que a nadie, y tus 10 primeros arreglos van sin comisión de servicio.</p>';
      f.querySelector('b').textContent='¡Listo, '+n+'!';
    }catch(x){err.textContent=/^[A-ZÁÉÍÓÚ¿]/.test(x.message)&&x.message.length<90?x.message:'No se pudo guardar. Intenta de nuevo.';b.disabled=false;b.textContent='Pedir mi arreglo'}
  });
})();
