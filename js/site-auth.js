(function integration(){
  'use strict';
  const db=window.supabase?.createClient('https://kjxwecacomkbyfqvnrob.supabase.co', "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtqeHdlY2Fjb21rYnlmcXZucm9iIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQxMTM4MTIsImV4cCI6MjEwOTY4OTgxMn0.NHXQQsLWl2gs1tlM8jsA5U9XyeFK6k75jTFC_-_WTcU");
  let current=null, busy=false, timer=null, pending=Promise.resolve(), remoteReady=false, recovering=false;
  window.schoolAdminContext=()=>({db,profile:current});
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const msg=e=>alert(e?.message||String(e||'خطای نامشخص'));
  function login(message=''){
    h(`<div class="card lg"><h2>🔑 ورود به حساب</h2>
      ${message?`<p>${esc(message)}</p>`:''}
      <input id="online-user" autocomplete="username" placeholder="نام کاربری دانش‌آموز یا ایمیل معلم">
      <input id="online-pass" type="password" autocomplete="current-password" placeholder="رمز عبور">
      <button style="width:100%" onclick="onlineLogin()">ورود 🚀</button>
      <button style="width:100%;background:var(--p)" onclick="onlineRegisterPage()">ثبت‌نام دانش‌آموز ✨</button>
      <button style="width:100%" onclick="onlineForgot()">فراموشی رمز مدیر یا معلم</button></div>`);
  }
  async function emailFor(name){
    if(name.includes('@')) return name;
    const n=name.toLowerCase().replace(/[يى]/g,'ی').replace(/ك/g,'ک')
      .replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632))
      .replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776))
      .replace(/[\u064B-\u0652\u0670\u0640\u200C\u200D]/g,'')
      .replace(/[\s.,\u060C\u061F?!:;\u00AB\u00BB"'…-]+/g,' ').trim();
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(n));
    return 's'+[...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,32)+'@students.thirdgrade.invalid';
  }
  async function enter(user){
    const {data:p,error}=await db.from('profiles').select('*').eq('id',user.id).single();
    if(error) throw error;
    if(!p||p.is_active===false) throw Error('حساب هنوز فعال نشده است.');
    if(!['student','teacher','admin'].includes(p.role)) throw Error('نقش حساب شناخته نشد.');
    if(p.role==='student'){
      const r=await db.from('class_members').select('status').eq('student_id',user.id);
      if(r.error) throw r.error;
      if(!r.data?.some(m=>['approved','active'].includes(String(m.status).toLowerCase())))
        throw Error('ثبت‌نام در انتظار تأیید معلم است.');
    }
    current=p;
    remoteReady=false;
    if(p.role==='student'){
      const scope=CK||'default';
      const result=await db.from('student_progress').select('progress').eq('user_id',user.id).eq('scope',scope).maybeSingle();
      if(!result.error){
        remoteReady=true;
        const saved=result.data?.progress;
        if(saved&&typeof saved==='object'){
          D.users??={};
          const n=p.username||p.nickname||'دانش‌آموز';
          Object.defineProperty(D.users,n,{value:{pts:Number(saved.pts)||0,ok:Number(saved.ok)||0,no:Number(saved.no)||0,pr:saved.pr||{},log:Array.isArray(saved.log)?saved.log:[]},writable:true,enumerable:true,configurable:true});
        }
      }
    }
    onlineRoute();
  }
  async function teacherPanel(){
    const r=await db.from('classes').select('id,name,grade_label').order('name');
    if(r.error) throw r.error;
    let html='<div class="card"><h2>👩‍🏫 پنل کلاس‌ها</h2>'+(current?.role==='admin'?'<button onclick="onlineAdmin()">بازگشت به مدیریت</button>':'')+'<button onclick="onlineLogout()">خروج</button></div>';
    for(const c of r.data||[]){
      const m=await db.from('class_members').select('student_id,status').eq('class_id',c.id);
      html+=`<div class="card"><h3>${esc(c.name)}</h3><p>${esc(c.grade_label)}</p>`;
      if(m.error){html+='<p>دریافت اعضا انجام نشد.</p></div>';continue;}
      const ids=(m.data||[]).map(x=>x.student_id);
      const p=ids.length?await db.from('profiles').select('id,username,nickname').in('id',ids):{data:[]};
      if(p.error) html+='<p>دریافت نام‌ها انجام نشد.</p>';
      for(const mbr of m.data||[]){
        const p1=p.data?.find(x=>x.id===mbr.student_id);
        html+=`<div class="card"><b>${esc(p1?.nickname||p1?.username||'دانش‌آموز')}</b><p>${esc(mbr.status)}</p>`;
        if(mbr.status==='pending'&&/^[0-9a-f-]{36}$/i.test(c.id)&&/^[0-9a-f-]{36}$/i.test(mbr.student_id))
          html+=`<button onclick="onlineReview('${c.id}','${mbr.student_id}','approve')">تأیید</button> <button onclick="onlineReview('${c.id}','${mbr.student_id}','reject')">رد</button>`;
        html+='</div>';
      }
      html+='</div>';
    }
    h(html);
  }
  window.onlineRoute=()=>{
    if(!current) return login();
    if(current.role==='teacher') {teacherPanel().catch(msg);return;}
    if(current.role==='admin') return onlineAdmin();
    if(window.schoolStudentHome) return window.schoolStudentHome();
    return window.schoolLegacyStudentHome();
  };
  window.schoolLegacyStudentHome=()=>{
    if(current?.role!=='student')return;
    const n=current.username||current.nickname||'دانش‌آموز';
    D.cur=n;D.users??={};
    if(!Object.hasOwn(D.users,n)) Object.defineProperty(D.users,n,{value:{pts:0,ok:0,no:0,pr:{},log:[]},writable:true,enumerable:true,configurable:true});
    home();
    if(!remoteReady){const note=document.createElement('p');note.textContent='امتیازها فعلاً فقط روی این دستگاه ذخیره می‌شوند.';document.getElementById('app')?.prepend(note);}
  };
  window.onlineLogin=async()=>{
    if(busy)return;
    const n=($('#online-user')?.value||'').trim(),p=$('#online-pass')?.value||'';
    if(!n||!p)return alert('نام کاربری و رمز را وارد کن.');
    busy=true;
    try{
      const r=await db.auth.signInWithPassword({email:await emailFor(n),password:p});
      if(r.error)throw r.error;
      await enter(r.data.user);
    }catch(e){current=null;login(e.message||'ورود انجام نشد.');}
    finally{busy=false;}
  };
  window.onlineRegisterPage=()=>h(`<div class="card lg"><h2>✨ ثبت‌نام دانش‌آموز</h2>
    <input id="reg-name" placeholder="نام کاربری">
    <input id="reg-nick" placeholder="نام و نام خانوادگی">
    <input id="reg-code" placeholder="کد کلاس">
    <input id="reg-pass" type="password" autocomplete="new-password" placeholder="رمز عبور">
    <input id="reg-pass2" type="password" autocomplete="new-password" placeholder="تکرار رمز">
    <button onclick="onlineRegister()">ثبت‌نام</button> <button onclick="onlineShowLogin()">بازگشت</button></div>`);
  window.onlineRegister=async()=>{
    if(busy)return;
    const n=$('#reg-name').value.trim(),nickname=$('#reg-nick').value.trim(),code=$('#reg-code').value.trim(),p=$('#reg-pass').value;
    if(n.length<3||n.length>40||!/^[\u0600-\u06FF\u200C A-Za-z0-9._-]+$/.test(n)||!nickname||!code||p.length<6||p!==$('#reg-pass2').value)
      return alert('نام، کد کلاس و رمز حداقل شش‌حرفی را بررسی کن.');
    busy=true;
    try{
      const r=await db.auth.signUp({email:await emailFor(n),password:p,options:{data:{username:n,nickname,join_code:code}}});
      if(r.error)throw r.error;
      if(r.data.session){await db.auth.signOut();login('درخواست ثبت‌نام ارسال شد. پس از تأیید معلم وارد شو.');}
      else login('ثبت‌نام نیاز به تأیید ایمیل دارد. با مسئول سایت تماس بگیر.');
    }catch(e){msg(e);}finally{busy=false;}
  };
  window.onlineReview=async(classId,studentId,action)=>{
    if(!['teacher','admin'].includes(current?.role)||!['approve','reject'].includes(action))return;
    const r=await db.rpc('review_member',{p_class_id:classId,p_student_id:studentId,p_action:action});
    if(r.error)return msg(r.error);
    teacherPanel().catch(msg);
  };
  window.onlineLogout=async()=>{
    await flushProgress();
    const r=await db.auth.signOut();
    if(r.error)return msg(r.error);
    current=null;AD=0;D.cur='';sv();login();
  };
  function saveProgress(){
    if(!remoteReady||current?.role!=='student'||!D.cur)return;
    const u=D.users?.[D.cur]; if(!u)return;
    const row={user_id:current.id,scope:CK||'default',progress:JSON.parse(JSON.stringify(u)),updated_at:new Date().toISOString()};
    pending=pending.then(async()=>{
      const r=await db.from('student_progress').upsert(row,{onConflict:'user_id,scope'});
      if(r.error){remoteReady=false;console.warn('Progress sync failed',r.error.message);}
    }).catch(()=>{remoteReady=false;});
  }
  function flushProgress(){if(timer){clearTimeout(timer);timer=null;saveProgress();}return pending;}
  window.queueOnlineProgress=()=>{if(!remoteReady||current?.role!=='student')return;clearTimeout(timer);timer=setTimeout(()=>{timer=null;saveProgress();},600);};
  window.addEventListener('pagehide',()=>{if(timer)flushProgress();});
  window.onlineAdmin=()=>{
    if(current?.role!=='admin')return login();
    AD=1;
    h('<div class="card"><h2>⚙️ پنل مدیر</h2><p>مدیریت کلاس‌ها و درخواست‌ها</p><button onclick="onlineClasses()">کلاس‌ها و درخواست‌ها</button> <button onclick="onlineEdit()">ویرایش محتوای محلی</button> <button onclick="onlineLogout()">خروج</button></div>');
  };
  window.onlineClasses=()=>{if(current?.role==='admin')teacherPanel().catch(msg);};
  window.onlineEdit=()=>{if(current?.role==='admin'){AD=1;ap();}};
  window.onlineShowLogin=()=>login();
  window.onlineForgot=()=>h(`<div class="card lg"><h2>بازیابی رمز</h2>
    <p>ایمیل حساب مدیر یا معلم را وارد کن تا لینک بازیابی ارسال شود.</p>
    <input id="recover-email" type="email" autocomplete="email" placeholder="ایمیل حساب">
    <button onclick="onlineSendRecovery()">ارسال لینک</button>
    <button onclick="onlineShowLogin()">بازگشت</button></div>`);
  window.onlineSendRecovery=async()=>{
    if(busy)return;
    const email=$('#recover-email')?.value.trim();
    if(!email||!/^\S+@\S+\.\S+$/.test(email))return alert('ایمیل معتبر را وارد کن.');
    busy=true;
    try{
      const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
      if(error)throw error;
      login('اگر حسابی با این ایمیل وجود داشته باشد، لینک بازیابی ارسال می‌شود. پوشه هرزنامه را هم بررسی کن.');
    }catch(e){h(`<div class="card"><p>${esc(e.message||'ارسال لینک انجام نشد.')}</p><button onclick="onlineForgot()">تلاش دوباره</button></div>`);}
    finally{busy=false;}
  };
  function recoveryPage(message=''){
    h(`<div class="card lg"><h2>تعیین رمز جدید</h2>
      ${message?`<p>${esc(message)}</p>`:''}
      <input id="new-password" type="password" autocomplete="new-password" placeholder="رمز جدید">
      <input id="confirm-password" type="password" autocomplete="new-password" placeholder="تکرار رمز جدید">
      <button onclick="onlineFinishRecovery()">ذخیره رمز جدید</button></div>`);
  }
  window.onlineFinishRecovery=async()=>{
    if(!recovering||busy)return;
    const p=$('#new-password')?.value,q=$('#confirm-password')?.value;
    if(!p||p.length<8||p!==q)return recoveryPage('رمز باید دست‌کم ۸ نویسه باشد و هر دو فیلد یکسان باشند.');
    busy=true;
    try{
      const {error}=await db.auth.updateUser({password:p});
      if(error)throw error;
      recovering=false;
      await db.auth.signOut();
      history.replaceState(null,'',location.pathname);
      login('رمز تغییر کرد. با رمز جدید وارد شو.');
    }catch(e){recoveryPage(e.message||'تغییر رمز انجام نشد.');}
    finally{busy=false;}
  };
  window.login=()=>login();
  window.rgf=()=>onlineRegisterPage();
  window.rg=()=>onlineRegister();
  window.go=()=>onlineLogin();
  window.adm=()=>login('برای ورود مدیر، ایمیل و رمز حساب مدیر را وارد کن.');
  if(!db){login('ارتباط با سرویس ورود برقرار نشد.');return;}
  db.auth.onAuthStateChange((event)=>{
    if(event==='PASSWORD_RECOVERY'){recovering=true;recoveryPage();}
  });
  db.auth.getSession().then(async r=>{
    if(r.error)throw r.error;
    if(recovering)return;
    if(r.data.session)await enter(r.data.session.user);
    else login();
  }).catch(e=>{current=null;login(e.message||'خطا در ورود');});
})();

