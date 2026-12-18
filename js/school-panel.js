(function(){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const types={syn:'هم‌معنی',ant:'مخالف',fam:'هم‌خانواده',cat:'دسته‌بندی',char:'کامل کردن کلمه',fill:'کامل کردن جمله',comp:'درک مطلب',tf:'درست و نادرست',spell:'املا',pant:'پانتومیم',dict:'املای گفتاری'};
const ctx=()=>window.schoolAdminContext?.()||{};
const btn=(label,action,id='',extra='')=>'<button type="button" data-sa="'+esc(action)+'" data-id="'+esc(id)+'" '+extra+'>'+esc(label)+'</button>';
const input=(name,label,value='',type='text',extra='')=>'<label>'+esc(label)+'<input name="'+esc(name)+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';
const select=(name,label,items,value='',extra='')=>'<label>'+esc(label)+'<select name="'+esc(name)+'" '+extra+'>'+items.map(x=>'<option value="'+esc(x[0])+'" '+(String(x[0])===String(value)?'selected':'')+'>'+esc(x[1])+'</option>').join('')+'</select></label>';
const card=(title,body)=>'<div class="card"><h3>'+esc(title)+'</h3>'+body+'</div>';
const form=(kind,body,label='ذخیره')=>'<form data-sa-form="'+kind+'">'+body+'<button type="submit">'+esc(label)+'</button></form>';
let data=null,tabName='classes',classId='',editId='',lessonId='',assessmentId='',message='',serial=0;
const arr=k=>data?.[k]||[];
const by=(k,id)=>arr(k).find(x=>x.id===id);
const classOptions=()=>arr('classes').map(x=>[x.id,x.name]);
const lessonOptions=()=>arr('lessons').map(x=>[x.id,x.grade_name+' / '+x.book_name+' / '+x.chapter_name+' / '+x.title]);
const memberOptions=()=>arr('members').filter(x=>x.class_id===classId&&x.status==='active').map(x=>[x.student_id,x.nickname]);
const nameOf=(k,id)=>by(k,id)?.title||by(k,id)?.name||'';
function errorText(e){return ({not_allowed:'اجازه انجام این کار را ندارید.',question_locked:'این سؤال در آزمون استفاده شده و قابل تغییر نیست.',not_draft:'آزمون دیگر پیش‌نویس نیست.',student_not_active:'دانش‌آموز عضو فعال کلاس نیست.',invalid_key:'پاسخ درست باید در گزینه‌ها باشد.',assessment_has_no_questions:'ابتدا سؤال آزمون را انتخاب کنید.'})[e?.message]||e?.message||'ارتباط برقرار نشد.';}
async function rpc(name,args){const db=ctx().db;if(!db)throw Error('سرویس ورود آماده نیست.');const r=await db.rpc(name,args);if(r.error)throw r.error;return r.data;}
async function action(kind,p){return rpc('school_admin_action',{p_action:kind,p});}
async function load(msg=''){
 const n=++serial;
 try{const d=await rpc('school_admin_data');if(n!==serial)return;data=d;message=msg;
 if(!arr('classes').some(x=>x.id===classId))classId=arr('classes')[0]?.id||'';
 if(!arr('lessons').some(x=>x.id===lessonId))lessonId=arr('lessons')[0]?.id||'';
 render();
 }catch(e){if(n!==serial)return;h(card('پنل مدیریت آنلاین','<p>'+esc(errorText(e))+'</p>'+btn('تلاش دوباره','reload')+btn('خروج','logout')));}
}
window.onlineAdmin=()=>{if(ctx().profile?.role!=='admin')return;tabName='classes';editId='';h(card('پنل مدیریت','<p>در حال دریافت اطلاعات…</p>'));load();};
function classSelect(){return select('class','کلاس',classOptions(),classId,'data-sa-select="class"');}
function classes(){
 const c=by('classes',classId), e=by('classes',editId);
 let out=card('کلاس‌ها',classSelect()+btn('کلاس جدید','new-class')+(c?btn('ویرایش کلاس','edit-class',c.id):''));
 if(c){
 out+=card(c.name,'<p>'+esc(c.grade_label||'')+' · '+esc(arr('teachers').find(t=>t.id===c.owner_id)?.nickname||'معلم')+(c.archived?' · بایگانی':'')+'</p><p>کد عضویت <b dir="ltr">'+esc(c.code||'—')+'</b></p>'+btn('ساخت کد تازه','reset-code',c.id)+btn(c.is_enabled?'غیرفعال کردن کد':'فعال کردن کد','toggle-code',c.id));
 const ms=arr('members').filter(x=>x.class_id===c.id);
 out+=card('اعضا و درخواست‌ها',ms.length?ms.map(m=>'<div class="row"><span>'+esc(m.nickname)+' · '+esc(({pending:'در انتظار',active:'فعال',removed:'حذف‌شده',blocked:'مسدود'})[m.status]||m.status)+'</span>'+ (m.status==='pending'?btn('تأیید','review',m.student_id,'data-mode="approve"')+btn('رد','review',m.student_id,'data-mode="reject"'):m.status==='active'?btn('حذف از کلاس','review',m.student_id,'data-mode="remove"'):btn('تأیید عضویت','review',m.student_id,'data-mode="approve"'))+'</div>').join(''):'<p>عضوی ثبت نشده است.</p>');
 out+=card('درس‌های کلاس',arr('lessons').length?arr('lessons').map(l=>{const open=arr('class_lessons').some(x=>x.class_id===c.id&&x.lesson_id===l.id&&x.is_open);return '<div class="row"><span>'+esc(l.title)+'</span>'+btn(open?'بستن':'باز کردن','toggle-lesson',l.id,'data-open="'+(!open)+'"')+'</div>';}).join(''):'<p>ابتدا در بخش محتوا درس اضافه کن.</p>');
 }
 if(editId==='new'||e){out+=card(e?'ویرایش کلاس':'کلاس جدید',form('class_save',
 (e?'':select('owner_id','معلم',[['','انتخاب معلم'],...arr('teachers').map(t=>[t.id,t.nickname])],'','required'))+
 input('name','نام کلاس',e?.name||'','text','required maxlength="120"')+input('grade_label','پایه',e?.grade_label||'')+
 (e?'<label><input type="checkbox" name="archived" '+(e.archived?'checked':'')+'> بایگانی کلاس</label>':'')));}
 return out;
}
function content(){
 const l=by('lessons',lessonId),e=by('lessons',editId),q=by('questions',editId);
 let out=card('درس‌ها',select('lesson','درس',lessonOptions(),lessonId,'data-sa-select="lesson"')+btn('درس جدید','new-lesson')+(l?btn('ویرایش درس','edit-lesson',l.id):'')+btn('انتقال درس‌های آماده','import'));
 if(editId==='import'){
 const lessons=[];for(const g of D.grades||[])for(const b of g.books||[])for(const c of b.ch||[])for(const x of c.ls||[])lessons.push([x.id,g.n+' / '+b.n+' / '+c.n+' / '+x.n]);
 out+=card('انتقال از محتوای آماده', '<p>درس و سؤال‌های آن به بانک آنلاین اضافه می‌شوند. درس موجود با همان کد دوباره وارد نمی‌شود. پس از انتقال، درس را برای کلاس باز کن.</p>'+form('import',select('legacy','درس آماده',lessons,lessons[0]?.[0]),'انتقال درس')+btn('انتقال همه درس‌ها','import-all'));
 }
 if(editId==='new-lesson'||(e&&!q)){out+=card(e?'ویرایش درس':'درس جدید',form('lesson_save',input('code','کد درس',e?.code||'','text','required maxlength="40"')+input('grade_name','پایه',e?.grade_name||'سوم دبستان','text','required')+input('book_name','کتاب',e?.book_name||'فارسی سوم','text','required')+input('chapter_name','فصل',e?.chapter_name||'')+input('title','عنوان درس',e?.title||'','text','required maxlength="120"')+input('sort_order','ترتیب',e?.sort_order||0,'number')));}
 if(l){
 out+=card('سؤال‌های '+l.title,btn('سؤال جدید','new-question')+arr('questions').filter(x=>x.lesson_id===l.id).map(x=>'<div class="row"><span>'+esc(types[x.game_type]||x.game_type)+' · '+esc(x.prompt)+(x.practice_enabled?' · تمرینی':' · آزمون')+'</span>'+btn('ویرایش','edit-question',x.id)+btn(x.is_active?'غیرفعال':'فعال','toggle-question',x.id)+'</div>').join(''));
 if(editId==='new-question'||q){
 const opts=(q?.options||[]).filter(x=>x!==q?.correct_answer);
 out+=card(q?'ویرایش سؤال':'سؤال جدید',form('question_save',select('game_type','نوع بازی',Object.entries(types),q?.game_type||'syn')+input('prompt','متن سؤال',q?.prompt||'','text','required maxlength="1000"')+input('correct_answer','پاسخ درست',q?.correct_answer||'','text','required')+'<label>گزینه‌های نادرست، هر خط یک گزینه<textarea name="wrong">'+esc(opts.join('\n'))+'</textarea></label>'+select('difficulty','سختی',[[1,'آسان'],[2,'متوسط'],[3,'سخت']],q?.difficulty||1)+select('source','منبع',[['x','تکمیلی'],['b','کتاب']],q?.source||'x')+select('practice_enabled','نوع استفاده',[['true','تمرینی'],['false','فقط آزمون']],String(q?.practice_enabled??true))));
 }
 }
 return out;
}
function exams(){
 const a=by('assessments',editId);
 let out=card('آزمون و مسابقه',classSelect()+btn('آزمون جدید','new-exam')+arr('assessments').filter(x=>x.class_id===classId).map(x=>'<div class="row"><span>'+esc(x.title)+' · '+esc(({draft:'پیش‌نویس',published:'منتشرشده',closed:'پایان‌یافته'})[x.status])+'</span>'+(x.status==='draft'?btn('ویرایش','edit-exam',x.id)+btn('انتشار','publish-exam',x.id):x.status==='published'?btn('پایان آزمون','close-exam',x.id):'')+'</div>').join(''));
 if(editId==='new-exam'||a?.status==='draft'){
 out+=card(a?'ویرایش آزمون':'آزمون جدید',form('assessment_save',input('title','عنوان',a?.title||'','text','required maxlength="120"')+input('description','توضیحات',a?.description||'')+select('kind','نوع',[['exam','آزمون'],['contest','مسابقه']],a?.kind||'exam')+input('duration_seconds','زمان به ثانیه، خالی برای بدون محدودیت',a?.duration_seconds||'','number','min="30" max="14400"')+input('max_attempts','تعداد تلاش',a?.max_attempts||1,'number','min="1" max="20" required')+select('results_visibility','نمایش نتیجه',[['immediate','بلافاصله'],['after_close','پس از پایان'],['hidden','پنهان']],a?.results_visibility||'immediate')+'<label><input type="checkbox" name="shuffle_questions" '+(a?.shuffle_questions?'checked':'')+'> ترتیب تصادفی</label><label><input type="checkbox" name="show_leaderboard" '+(a?.show_leaderboard?'checked':'')+'> نمایش رتبه‌بندی</label>'));
 if(a){
 const selected=arr('assessment_questions').filter(x=>x.assessment_id===a.id);
 const qs=arr('questions').filter(x=>x.is_active&&!x.practice_enabled);
 out+=card('سؤال‌های آزمون',qs.length?form('assessment_questions',qs.map(q=>{const s=selected.find(x=>x.question_id===q.id);return '<label><input type="checkbox" name="qid" value="'+esc(q.id)+'" '+(s?'checked':'')+'> '+esc(q.prompt)+' <input type="number" min="0.1" max="100" step="0.1" name="points-'+esc(q.id)+'" value="'+esc(s?.points||1)+'" style="width:5em"></label>';}).join(''),'ذخیره سؤال‌ها'):'<p>در بانک سؤال یک سؤال «فقط آزمون» بساز.</p>');
 }
 }
 return out;
}
function grades(){
 const g=by('grades',editId);
 let out=card('نمره‌های دستی',classSelect()+btn('نمره جدید','new-grade')+arr('grades').filter(x=>x.class_id===classId).map(x=>'<div class="row"><span>'+esc(arr('members').find(m=>m.class_id===classId&&m.student_id===x.student_id)?.nickname||'')+' · '+esc(x.title)+' · '+esc(x.score)+' / '+esc(x.max_score)+'</span>'+btn('ویرایش','edit-grade',x.id)+'</div>').join(''));
 if(editId==='new'||g)out+=card('ثبت نمره',form('grade_save',select('student_id','دانش‌آموز',memberOptions(),g?.student_id||memberOptions()[0]?.[0],g?'disabled':'required')+input('title','عنوان',g?.title||'','text','required')+input('score','نمره',g?.score??'','number','step="any" min="0" required')+input('max_score','از',g?.max_score||20,'number','step="any" min="0.1" required')+input('graded_on','تاریخ',g?.graded_on||new Date().toISOString().slice(0,10),'date','required')+input('note','یادداشت',g?.note||'')));
 return out;
}
function reports(){
 const members=arr('members').filter(x=>x.class_id===classId);
 return card('گزارش عملکرد',classSelect()+members.map(m=>{
 const r=arr('results').filter(x=>x.student_id===m.student_id&&by('assessments',x.assessment_id)?.class_id===classId);
 const qs=new Set(arr('class_lessons').filter(x=>x.class_id===classId).map(x=>x.lesson_id));
 const p=arr('practice').filter(x=>x.student_id===m.student_id&&qs.has(by('questions',x.question_id)?.lesson_id));
 return '<details><summary>'+esc(m.nickname)+' · '+esc(m.status)+'</summary><p>تمرین‌ها '+p.length+' · امتیاز '+p.reduce((a,x)=>a+Number(x.points||0),0)+'</p>'+r.map(x=>'<p>'+esc(nameOf('assessments',x.assessment_id))+' · '+esc(x.score)+' / '+esc(x.max_score)+' · '+esc(x.percent)+'٪</p>').join('')+'</details>';
 }).join(''));
}
function render(){
 const tabs=[['classes','کلاس‌ها'],['content','محتوا و سؤال‌ها'],['exams','آزمون و مسابقه'],['grades','نمره‌ها'],['reports','گزارش‌ها']];
 h(card('⚙️ پنل مدیر آنلاین',tabs.map(([k,n])=>btn(n,'tab',k,k===tabName?'aria-current="page"':'')).join('')+btn('به‌روزرسانی','reload')+btn('خروج','logout')+(message?'<p role="status">'+esc(message)+'</p>':''))+
 ({classes,content,exams,grades,reports}[tabName]||classes)());
}
async function perform(kind,p){
 try{message='';const r=await action(kind,p);editId='';if(kind==='lesson_save'||kind==='lesson_import')lessonId=r?.id||lessonId;if(kind==='class_save')classId=r?.id||classId;await load('ذخیره شد.');}
 catch(e){message=errorText(e);render();}
}
function legacyPayload(g,b,c,l){
 const questions=(l.q||[]).filter(q=>types[q.t]&&q.q&&q.a).map(q=>({game_type:q.t,prompt:q.q,correct_answer:q.a,options:q.t==='dict'?[]:[...new Set([q.a,...(q.w||[])].filter(Boolean))].slice(0,8),difficulty:q.l||1,source:q.s==='b'?'b':'x'})).filter(q=>q.game_type==='dict'||q.options.length>=2);
 return {code:'legacy-'+l.id,grade_name:g.n,book_name:b.n,chapter_name:c.n,title:l.n,sort_order:0,questions};
}
document.addEventListener('change',e=>{
 const k=e.target.dataset?.saSelect;if(!k)return;
 if(k==='class'){classId=e.target.value;editId='';}else if(k==='lesson'){lessonId=e.target.value;editId='';}render();
});
document.addEventListener('click',async e=>{
 const b=e.target.closest?.('[data-sa]');if(!b)return;
 const a=b.dataset.sa,id=b.dataset.id;
 if(a==='tab'){tabName=id;editId='';message='';render();return;}
 if(a==='reload'){await load();return;}
 if(a==='logout'){window.onlineLogout();return;}
 if(a==='import-all'&&confirm('همه درس‌های آماده به بانک آنلاین منتقل شوند؟')){
 const list=[];for(const g of D.grades)for(const b of g.books)for(const c of b.ch)for(const l of c.ls)list.push(legacyPayload(g,b,c,l));
 b.disabled=true;const status=document.createElement('p');b.after(status);let done=0;const failed=[];
 for(const p of list){try{await action('lesson_import',p);done++;}catch(err){failed.push(p.title+': '+errorText(err));}status.textContent=done+' / '+list.length;}
 await load(failed.length?'انتقال انجام شد. موارد ناموفق: '+failed.join('، '):'همه درس‌ها منتقل شدند.');return;
 }
 const edits={'new-class':'new','edit-class':id,'new-lesson':'new-lesson','edit-lesson':id,'new-question':'new-question','edit-question':id,'import':'import','new-exam':'new-exam','edit-exam':id,'new-grade':'new','edit-grade':id};
 if(a in edits){editId=edits[a];if(a==='edit-lesson'){lessonId=id;}if(a==='new-class')editId='new';render();return;}
 if(a==='reset-code'&&confirm('کد فعلی کلاس با کد تازه جایگزین شود؟'))await perform('code_reset',{class_id:id,enabled:true});
 if(a==='toggle-code'){const c=by('classes',id);await perform('code_toggle',{class_id:id,enabled:!c.is_enabled});}
 if(a==='review'&&confirm('وضعیت عضویت تغییر کند؟'))await perform('member_review',{class_id:classId,student_id:id,action:b.dataset.mode});
 if(a==='toggle-lesson')await perform('class_lesson',{class_id:classId,lesson_id:id,is_open:b.dataset.open==='true'});
 if(a==='toggle-question'){const q=by('questions',id);await perform('question_active',{id,active:!q.is_active});}
 if(a==='publish-exam'||a==='close-exam')if(confirm(a==='publish-exam'?'آزمون برای اعضای کلاس منتشر شود؟':'آزمون پایان یابد؟'))await perform('assessment_status',{id,status:a==='publish-exam'?'published':'closed'});
});
document.addEventListener('submit',async e=>{
 const f=e.target,k=f.dataset?.saForm;if(!k)return;e.preventDefault();
 const fd=new FormData(f),p=Object.fromEntries(fd.entries());const submit=f.querySelector('[type=submit]');if(submit)submit.disabled=true;
 try{
 if(k==='import'){
 let found;for(const g of D.grades)for(const b of g.books)for(const c of b.ch)for(const l of c.ls)if(l.id===p.legacy)found={g,b,c,l};
 if(!found)throw Error('درس پیدا نشد.');
 const {g,b,c,l}=found;
 await perform('lesson_import',legacyPayload(g,b,c,l));return;
 }
 if(k==='class_save'){if(editId!=='new')p.id=editId;p.archived=fd.has('archived');}
 if(k==='lesson_save'){if(by('lessons',editId))p.id=editId;}
 if(k==='question_save'){p.lesson_id=lessonId;if(by('questions',editId))p.id=editId;p.options=p.game_type==='dict'?[]:[...new Set([p.correct_answer,...p.wrong.split('\n').map(x=>x.trim()).filter(Boolean)])];delete p.wrong;p.practice_enabled=p.practice_enabled==='true';}
 if(k==='assessment_save'){p.class_id=classId;if(by('assessments',editId))p.id=editId;p.shuffle_questions=fd.has('shuffle_questions');p.show_leaderboard=fd.has('show_leaderboard');}
 if(k==='assessment_questions'){p.id=editId;p.questions=fd.getAll('qid').map(id=>({id,points:fd.get('points-'+id)||1}));}
 if(k==='grade_save'){p.class_id=classId;if(by('grades',editId)){p.id=editId;p.student_id=by('grades',editId).student_id;}}
 await perform(k,p);
 }catch(err){message=errorText(err);render();}finally{if(submit)submit.disabled=false;}
});
})();
(function(){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(label,action,id='')=>'<button type="button" data-learn="'+action+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
const card=(title,body)=>'<div class="card"><h3>'+esc(title)+'</h3>'+body+'</div>';
let classes=[],selected='',lessons=[],exams=[],grades=[],results=[],questions=[],attempt='',index=0,mode='',answers={},serial=0;
const db=()=>window.schoolAdminContext?.().db;
async function query(q){const r=await q;if(r.error)throw r.error;return r.data||[];}
async function rpc(name,p){const r=await db().rpc(name,p);if(r.error)throw r.error;return r.data;}
function fail(e){h(card('خطا','<p>'+esc(e?.message||'ارتباط برقرار نشد.')+'</p>'+button('بازگشت','home')));}
window.schoolStudentHome=async()=>{
 if(window.schoolAdminContext?.().profile?.role!=='student')return;
 mode='home';attempt='';const n=++serial;h(card('کلاس‌های من','<p>در حال دریافت…</p>'));
 try{
 const memberships=await query(db().from('class_members').select('class_id,status').eq('status','active'));
 const available=await query(db().from('lessons').select('id').limit(1));
 if(!available.length && window.schoolLegacyStudentHome){window.schoolLegacyStudentHome();return;}
 const ids=memberships.map(x=>x.class_id);
 classes=ids.length?await query(db().from('classes').select('id,name,grade_label').in('id',ids)):[];
 if(n!==serial)return;if(!classes.some(c=>c.id===selected))selected=classes[0]?.id||'';
 await showClass();
 }catch(e){if(n===serial)fail(e);}
};
async function showClass(){
 mode='home';const n=++serial;
 if(!selected){h(card('کلاس‌های من','<p>کلاس فعالی ندارید.</p>'+button('خروج','logout')));return;}
 h(card('کلاس‌های من','<p>در حال دریافت…</p>'));
 try{
 const [links,as,gs,rs]=await Promise.all([
 query(db().from('class_lessons').select('lesson_id,is_open').eq('class_id',selected).eq('is_open',true)),
 query(db().from('assessments').select('id,title,kind,status,description,duration_seconds').eq('class_id',selected).in('status',['published','closed'])),
 query(db().from('manual_grades').select('id,title,score,max_score,graded_on,note').eq('class_id',selected)),
 query(db().from('results').select('assessment_id,score,max_score,percent').eq('student_id',window.schoolAdminContext().profile.id))
 ]);
 const ls=links.length?await query(db().from('lessons').select('id,title,grade_name,book_name,chapter_name,sort_order').in('id',links.map(x=>x.lesson_id)).order('sort_order')):[];
 if(n!==serial)return;lessons=ls;exams=as;grades=gs;results=rs;
 const chooser='<label>کلاس<select data-learn-class>'+classes.map(c=>'<option value="'+esc(c.id)+'" '+(c.id===selected?'selected':'')+'>'+esc(c.name)+'</option>').join('')+'</select></label>';
 h(card('پنل دانش‌آموز',chooser+button('پیوستن به کلاس دیگر','join')+button('خروج','logout'))+
 card('درس‌های باز',ls.length?ls.map(l=>'<p>'+esc(l.title)+' '+button('شروع تمرین','lesson',l.id)+'</p>').join(''):'<p>هنوز درسی باز نشده است.</p>')+
 card('آزمون‌ها و مسابقه‌ها',as.length?as.map(a=>'<p>'+esc(a.title)+' '+(a.status==='published'?button('شروع آزمون','exam',a.id):'پایان‌یافته')+'</p>').join(''):'<p>آزمونی منتشر نشده است.</p>')+
 card('نمره‌های من',gs.map(g=>'<p>'+esc(g.title)+' · '+esc(g.score)+' / '+esc(g.max_score)+'</p>').join('')+
 rs.filter(r=>as.some(a=>a.id===r.assessment_id)).map(r=>'<p>'+esc(as.find(a=>a.id===r.assessment_id)?.title)+' · '+esc(r.score)+' / '+esc(r.max_score)+'</p>').join('')));
 }catch(e){if(n===serial)fail(e);}
}
function questionView(){
 const q=questions[index];if(!q){h(card('پایان',button('بازگشت','home')));return;}
 const options=q.options||[];
 const field=options.length?options.map((o,i)=>'<label><input type="radio" name="answer" value="'+esc(o)+'" required> '+esc(o)+'</label>').join(''):'<label>پاسخ<input name="answer" required maxlength="1000"></label>';
 h(card('سؤال '+(index+1)+' از '+questions.length,'<p>'+esc(q.prompt)+'</p>'+(q.game_type==='dict'?button('خواندن سؤال','speak'):'')+
 '<form data-learn-form="answer">'+field+'<button type="submit">ثبت پاسخ</button></form>'+button(mode==='exam'?'خروج از آزمون':'بازگشت','home')));
}
async function lesson(id){
 mode='practice';h(card('تمرین','<p>در حال دریافت…</p>'));
 try{questions=await query(db().from('questions').select('id,game_type,prompt,options').eq('lesson_id',id).eq('practice_enabled',true).eq('is_active',true));index=0;
 if(!questions.length){h(card('تمرین','<p>سؤالی برای این درس ثبت نشده است.</p>'+button('بازگشت','home')));return;}questionView();
 }catch(e){fail(e);}
}
async function exam(id){
 try{attempt=await rpc('start_attempt',{p_assessment_id:id});questions=await rpc('get_attempt_questions',{p_attempt_id:attempt});mode='exam';index=0;answers={};questionView();}catch(e){fail(e);}
}
document.addEventListener('change',e=>{if(e.target.matches('[data-learn-class]')){selected=e.target.value;showClass();}});
document.addEventListener('click',async e=>{
 const b=e.target.closest?.('[data-learn]');if(!b)return;
 const a=b.dataset.learn,id=b.dataset.id;
 if(a==='home'){await window.schoolStudentHome();return;}
 if(a==='logout'){window.onlineLogout();return;}
 if(a==='lesson'){await lesson(id);return;}
 if(a==='exam'){await exam(id);return;}
 if(a==='join'){h(card('پیوستن به کلاس','<form data-learn-form="join"><label>کد کلاس<input name="code" required></label><button type="submit">ارسال درخواست</button></form>'+button('بازگشت','home')));return;}
 if(a==='speak'){if('speechSynthesis' in window){const u=new SpeechSynthesisUtterance(questions[index].prompt);u.lang='fa-IR';speechSynthesis.speak(u);}return;}
 if(a==='next'){index++;if(index<questions.length)questionView();else h(card('تمرین پایان یافت',button('بازگشت','home')));return;}
 if(a==='submit-exam'){
 try{const r=await rpc('submit_attempt',{p_attempt_id:attempt});attempt='';h(card('آزمون ثبت شد','<p>پاسخ‌ها ثبت شدند.</p>'+button('بازگشت','home')));}catch(err){fail(err);}return;
 }
});
document.addEventListener('submit',async e=>{
 const f=e.target,k=f.dataset?.learnForm;if(!k)return;e.preventDefault();const p=new FormData(f);const b=f.querySelector('button');b.disabled=true;
 try{
 if(k==='join'){const id=await rpc('join_class',{p_code:p.get('code')});h(card('درخواست عضویت','<p>'+esc(id?'درخواست ثبت شد.':'کد کلاس معتبر نیست.')+'</p>'+button('بازگشت','home')));return;}
 const answer=p.get('answer'),q=questions[index];
 if(mode==='practice'){
 const r=await rpc('check_practice_answer',{p_question_id:q.id,p_answer:answer});
 h(card(r.correct?'پاسخ درست':'پاسخ ثبت شد','<p>پاسخ درست: '+esc(r.correct_answer)+'</p><p>امتیاز '+esc(r.points)+'</p>'+button('سؤال بعدی','next')));
 }else{
 await rpc('save_answer',{p_attempt_id:attempt,p_question_id:q.question_id,p_answer:answer});
 index++;if(index<questions.length)questionView();else h(card('پایان آزمون',button('ثبت نهایی آزمون','submit-exam')));
 }
 }catch(err){b.disabled=false;const p=document.createElement('p');p.textContent=err.message||'خطا در ثبت';f.appendChild(p);}
});
})();
