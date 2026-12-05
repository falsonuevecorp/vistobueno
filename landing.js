const st=document.getElementById('sticky'),c1=document.getElementById('cta1'),fin=document.querySelector('.final');
function u(){const on=c1.getBoundingClientRect().bottom<0&&fin.getBoundingClientRect().top>innerHeight*.85;st.classList.toggle('show',on);st.setAttribute('aria-hidden',String(!on));st.querySelector('a').tabIndex=on?0:-1;}
addEventListener('scroll',u,{passive:true});u();
