-- School administration for existing Third-Grade tables.
-- All operations are restricted to active administrator profiles.
alter table public.profiles
  drop constraint if exists profiles_role_check,
  add constraint profiles_role_check check (role in ('student','teacher','admin'));
create or replace function private.school_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
 select exists (select 1 from public.profiles
 where id = (select auth.uid()) and role = 'admin' and is_active);
$$;
revoke all on function private.school_admin() from public, anon;
grant execute on function private.school_admin() to authenticated;

create or replace function public.school_admin_data()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
 if not private.school_admin() then raise exception 'not_allowed'; end if;
 return jsonb_build_object(
 'teachers', coalesce((select jsonb_agg(x) from (select id,nickname from public.profiles where role='teacher' and is_active order by nickname) x),'[]'),
 'classes', coalesce((select jsonb_agg(x) from (select c.id,c.name,c.grade_label,c.owner_id,c.archived,j.code,j.is_enabled from public.classes c left join public.class_join_codes j on j.class_id=c.id order by c.name) x),'[]'),
 'members', coalesce((select jsonb_agg(x) from (select m.class_id,m.student_id,m.status,p.nickname from public.class_members m join public.profiles p on p.id=m.student_id order by p.nickname) x),'[]'),
 'lessons', coalesce((select jsonb_agg(x) from (select id,code,grade_name,book_name,chapter_name,title,sort_order from public.lessons order by grade_name,book_name,sort_order,title) x),'[]'),
 'questions', coalesce((select jsonb_agg(x) from (select q.id,q.lesson_id,q.game_type,q.prompt,q.options,q.difficulty,q.source,q.practice_enabled,q.is_active,k.correct_answer from public.questions q left join public.question_keys k on k.question_id=q.id order by q.created_at) x),'[]'),
 'class_lessons', coalesce((select jsonb_agg(x) from (select class_id,lesson_id,is_open from public.class_lessons) x),'[]'),
 'assessments', coalesce((select jsonb_agg(x) from (select id,class_id,title,description,kind,status,starts_at,ends_at,duration_seconds,max_attempts,shuffle_questions,results_visibility,show_leaderboard from public.assessments order by created_at desc) x),'[]'),
 'assessment_questions', coalesce((select jsonb_agg(x) from (select assessment_id,question_id,sort_order,points from public.assessment_questions) x),'[]'),
 'grades', coalesce((select jsonb_agg(x) from (select id,class_id,student_id,title,score,max_score,graded_on,note from public.manual_grades order by graded_on desc) x),'[]'),
 'results', coalesce((select jsonb_agg(x) from (select assessment_id,student_id,score,max_score,percent,correct_count,wrong_count,duration_seconds from public.results) x),'[]'),
 'practice', coalesce((select jsonb_agg(x) from (select student_id,question_id,attempts,points,best_fraction from public.practice_progress) x),'[]')
 );
end $$;
revoke all on function public.school_admin_data() from public, anon;
grant execute on function public.school_admin_data() to authenticated;

create or replace function public.school_admin_action(p_action text, p jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
 v_id uuid; v_class uuid; v_student uuid; v_lesson uuid; v_q uuid;
 v_code text; v_action text; v_options text[]; v_key text; v_item jsonb; v_uid uuid := (select auth.uid());
begin
 if not private.school_admin() then raise exception 'not_allowed'; end if;
 if p is null or jsonb_typeof(p) <> 'object' then raise exception 'invalid_values'; end if;
 case p_action
 when 'class_save' then
   v_id := nullif(p->>'id','')::uuid;
   if char_length(btrim(coalesce(p->>'name',''))) not between 1 and 120 then raise exception 'invalid_name'; end if;
   if v_id is null then
     if not exists(select 1 from public.profiles where id=(p->>'owner_id')::uuid and role='teacher' and is_active) then raise exception 'teacher_required'; end if;
     insert into public.classes(owner_id,name,grade_label) values ((p->>'owner_id')::uuid,btrim(p->>'name'),nullif(btrim(p->>'grade_label'),'')) returning id into v_id;
   else
     update public.classes set name=btrim(p->>'name'),grade_label=nullif(btrim(p->>'grade_label'),''),archived=coalesce((p->>'archived')::boolean,false)
       where id=v_id;
     if not found then raise exception 'not_found'; end if;
   end if;
 when 'code_reset' then
   v_class := (p->>'class_id')::uuid;
   if not exists(select 1 from public.classes where id=v_class) then raise exception 'not_found'; end if;
   loop
     v_code := public.new_join_code();
     begin
       insert into public.class_join_codes(class_id,code,is_enabled) values(v_class,v_code,coalesce((p->>'enabled')::boolean,true))
       on conflict(class_id) do update set code=excluded.code,is_enabled=excluded.is_enabled,created_at=now();
       exit;
     exception when unique_violation then null;
     end;
   end loop;
 when 'code_toggle' then
   update public.class_join_codes set is_enabled=(p->>'enabled')::boolean where class_id=(p->>'class_id')::uuid;
   if not found then raise exception 'not_found'; end if;
 when 'member_review' then
   v_class := (p->>'class_id')::uuid; v_student := (p->>'student_id')::uuid; v_action := p->>'action';
   if v_action='approve' then
     update public.class_members set status='active',approved_at=now(),approved_by=v_uid,removed_at=null
       where class_id=v_class and student_id=v_student and status in ('pending','removed','blocked');
   elsif v_action in ('reject','remove','block') then
     update public.class_members set status=case when v_action='block' then 'blocked' else 'removed' end,removed_at=now()
       where class_id=v_class and student_id=v_student;
   else raise exception 'invalid_action'; end if;
   if not found then raise exception 'not_found'; end if;
 when 'lesson_save' then
   v_id := nullif(p->>'id','')::uuid;
   if char_length(btrim(coalesce(p->>'title',''))) not between 1 and 120 or char_length(btrim(coalesce(p->>'code',''))) not between 1 and 40
     or coalesce(btrim(p->>'grade_name'),'')='' or coalesce(btrim(p->>'book_name'),'')='' then raise exception 'invalid_values'; end if;
   if v_id is null then
     insert into public.lessons(owner_id,code,grade_name,book_name,chapter_name,title,sort_order)
     values(null,btrim(p->>'code'),btrim(p->>'grade_name'),btrim(p->>'book_name'),coalesce(btrim(p->>'chapter_name'),''),btrim(p->>'title'),coalesce((p->>'sort_order')::int,0)) returning id into v_id;
   else
     update public.lessons set code=btrim(p->>'code'),grade_name=btrim(p->>'grade_name'),book_name=btrim(p->>'book_name'),
       chapter_name=coalesce(btrim(p->>'chapter_name'),''),title=btrim(p->>'title'),sort_order=coalesce((p->>'sort_order')::int,0) where id=v_id;
     if not found then raise exception 'not_found'; end if;
   end if;
 when 'lesson_import' then
   if char_length(coalesce(p->>'code','')) not between 1 and 40 or
      jsonb_typeof(p->'questions') <> 'array' or jsonb_array_length(p->'questions') > 1000 then
     raise exception 'invalid_values';
   end if;
   perform pg_advisory_xact_lock(hashtextextended('school-lesson:' || (p->>'code'),0));
   select id into v_id from public.lessons where code=p->>'code' and owner_id is null limit 1;
   if v_id is null then
     v_id := (public.school_admin_action('lesson_save',p-'questions')->>'id')::uuid;
     for v_item in select value from jsonb_array_elements(p->'questions') loop
       perform public.school_admin_action('question_save',v_item || jsonb_build_object('lesson_id',v_id,'practice_enabled',true));
     end loop;
   end if;
 when 'class_lesson' then
   v_class := (p->>'class_id')::uuid; v_lesson := (p->>'lesson_id')::uuid;
   insert into public.class_lessons(class_id,lesson_id,is_open) values(v_class,v_lesson,(p->>'is_open')::boolean)
   on conflict(class_id,lesson_id) do update set is_open=excluded.is_open;
 when 'question_save' then
   v_id := nullif(p->>'id','')::uuid; v_lesson := (p->>'lesson_id')::uuid; v_key := btrim(p->>'correct_answer');
   select coalesce(array_agg(value),array[]::text[]) into v_options from jsonb_array_elements_text(coalesce(p->'options','[]'::jsonb));
   if coalesce(v_key,'')='' or (p->>'game_type'<>'dict' and not (v_key=any(v_options))) then raise exception 'invalid_key'; end if;
   select coalesce(array_agg(o order by random()),array[]::text[]) into v_options from unnest(v_options) o;
   if v_id is null then
     insert into public.questions(lesson_id,created_by,game_type,prompt,options,difficulty,source,practice_enabled,is_active)
     values(v_lesson,null,p->>'game_type',btrim(p->>'prompt'),v_options,coalesce((p->>'difficulty')::int,1),coalesce(p->>'source','x'),coalesce((p->>'practice_enabled')::boolean,false),true) returning id into v_id;
   else
     -- Remove the old key before changing options, then restore it in this transaction.
     if exists(select 1 from public.assessment_questions aq join public.attempts t on t.assessment_id=aq.assessment_id where aq.question_id=v_id) then raise exception 'question_locked'; end if;
     delete from public.question_keys where question_id=v_id;
     update public.questions set lesson_id=v_lesson,game_type=p->>'game_type',prompt=btrim(p->>'prompt'),options=v_options,
       difficulty=coalesce((p->>'difficulty')::int,1),source=coalesce(p->>'source','x'),practice_enabled=coalesce((p->>'practice_enabled')::boolean,false)
       where id=v_id;
     if not found then raise exception 'not_found'; end if;
   end if;
   insert into public.question_keys(question_id,correct_answer) values(v_id,v_key)
   on conflict(question_id) do update set correct_answer=excluded.correct_answer;
 when 'question_active' then
   update public.questions set is_active=(p->>'active')::boolean where id=(p->>'id')::uuid;
   if not found then raise exception 'not_found'; end if;
 when 'assessment_save' then
   v_id := nullif(p->>'id','')::uuid; v_class := (p->>'class_id')::uuid;
   if v_id is null then
     insert into public.assessments(class_id,created_by,title,description,kind,duration_seconds,max_attempts,shuffle_questions,results_visibility,show_leaderboard)
     values(v_class,v_uid,btrim(p->>'title'),nullif(p->>'description',''),coalesce(p->>'kind','exam'),nullif(p->>'duration_seconds','')::int,
       coalesce((p->>'max_attempts')::int,1),coalesce((p->>'shuffle_questions')::boolean,false),coalesce(p->>'results_visibility','immediate'),coalesce((p->>'show_leaderboard')::boolean,false)) returning id into v_id;
   else
     update public.assessments set title=btrim(p->>'title'),description=nullif(p->>'description',''),kind=coalesce(p->>'kind','exam'),
       duration_seconds=nullif(p->>'duration_seconds','')::int,max_attempts=coalesce((p->>'max_attempts')::int,1),
       shuffle_questions=coalesce((p->>'shuffle_questions')::boolean,false),results_visibility=coalesce(p->>'results_visibility','immediate'),
       show_leaderboard=coalesce((p->>'show_leaderboard')::boolean,false)
       where id=v_id and class_id=v_class and status='draft';
     if not found then raise exception 'not_draft'; end if;
   end if;
 when 'assessment_questions' then
   v_id := (p->>'id')::uuid;
   if not exists(select 1 from public.assessments where id=v_id and status='draft' for update) then raise exception 'not_draft'; end if;
   delete from public.assessment_questions where assessment_id=v_id;
   insert into public.assessment_questions(assessment_id,question_id,sort_order,points)
   select v_id,(x.value->>'id')::uuid,(x.ordinality-1)::int,coalesce((x.value->>'points')::numeric,1)
   from jsonb_array_elements(coalesce(p->'questions','[]')) with ordinality x(value,ordinality);
 when 'assessment_status' then
   v_id := (p->>'id')::uuid; v_action := p->>'status';
   if v_action not in ('published','closed') then raise exception 'invalid_action'; end if;
   update public.assessments set status=v_action where id=v_id and
     ((v_action='published' and status='draft') or (v_action='closed' and status='published'));
   if not found then raise exception 'invalid_status'; end if;
 when 'grade_save' then
   v_id := nullif(p->>'id','')::uuid; v_class := (p->>'class_id')::uuid; v_student := (p->>'student_id')::uuid;
   if not exists(select 1 from public.class_members where class_id=v_class and student_id=v_student and status='active') then raise exception 'student_not_active'; end if;
   if v_id is null then
     insert into public.manual_grades(class_id,student_id,created_by,title,score,max_score,graded_on,note)
     values(v_class,v_student,v_uid,btrim(p->>'title'),(p->>'score')::numeric,(p->>'max_score')::numeric,coalesce((p->>'graded_on')::date,current_date),nullif(p->>'note','')) returning id into v_id;
   else
     update public.manual_grades set title=btrim(p->>'title'),score=(p->>'score')::numeric,max_score=(p->>'max_score')::numeric,
       graded_on=coalesce((p->>'graded_on')::date,current_date),note=nullif(p->>'note','')
       where id=v_id and class_id=v_class and student_id=v_student;
     if not found then raise exception 'not_found'; end if;
   end if;
 else raise exception 'invalid_action';
 end case;
 return jsonb_build_object('id',v_id,'code',v_code);
end $$;
revoke all on function public.school_admin_action(text,jsonb) from public, anon;
grant execute on function public.school_admin_action(text,jsonb) to authenticated;
