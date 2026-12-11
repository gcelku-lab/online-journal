-- ===== 1. 테이블 =====
create table public.comments (
  id uuid default gen_random_uuid() not null,
  post_id uuid not null,
  author_id uuid not null,
  parent_id uuid,
  content text not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.figures (
  id uuid default gen_random_uuid() not null,
  doi text not null,
  label text not null,
  image_url text not null,
  created_by uuid,
  created_at timestamp with time zone default now() not null
);

create table public.invite_codes (
  code text not null,
  active boolean default true not null,
  created_at timestamp with time zone default now() not null
);

create table public.post_tags (
  post_id uuid not null,
  tag_id text not null,
  created_at timestamp with time zone default now() not null
);

create table public.posts (
  id uuid default gen_random_uuid() not null,
  author_id uuid not null,
  title text not null,
  journal text,
  doi text,
  content text default ''::text not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  status text default 'draft'::text not null,
  citation_count integer,
  citation_updated_at timestamp with time zone,
  authors text[],
  pub_date text,
  pmid text,
  published_at timestamp with time zone,
  is_journal_club boolean default false not null,
  journal_club_date date,
  pub_year integer
);

create table public.profiles (
  id uuid not null,
  display_name text not null,
  created_at timestamp with time zone default now() not null
);

create table public.tags (
  id text not null,
  canonical_name text not null,
  category text not null,
  synonyms text,
  status text default 'approved'::text not null
);

-- ===== 2. 제약조건 (기본키, 외래키 등) =====
alter table public.comments add constraint comments_pkey PRIMARY KEY (id);
alter table public.figures add constraint figures_pkey PRIMARY KEY (id);
alter table public.invite_codes add constraint invite_codes_pkey PRIMARY KEY (code);
alter table public.post_tags add constraint post_tags_pkey PRIMARY KEY (post_id, tag_id);
alter table public.posts add constraint posts_pkey PRIMARY KEY (id);
alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);
alter table public.tags add constraint tags_pkey PRIMARY KEY (id);
alter table public.figures add constraint figures_doi_label_key UNIQUE (doi, label);
alter table public.posts add constraint posts_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text])));
alter table public.comments add constraint comments_author_id_fkey FOREIGN KEY (author_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.comments add constraint comments_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES comments(id) ON DELETE CASCADE;
alter table public.comments add constraint comments_post_id_fkey FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE;
alter table public.figures add constraint figures_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.post_tags add constraint post_tags_post_id_fkey FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE;
alter table public.post_tags add constraint post_tags_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE;
alter table public.posts add constraint posts_author_id_fkey FOREIGN KEY (author_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- ===== 3. 인덱스 =====
CREATE INDEX post_tags_tag_id_idx ON public.post_tags USING btree (tag_id);
CREATE INDEX comments_post_id_idx ON public.comments USING btree (post_id);
CREATE INDEX posts_pub_year_idx ON public.posts USING btree (pub_year);
CREATE INDEX posts_status_updated_idx ON public.posts USING btree (status, updated_at DESC);
CREATE INDEX posts_citation_idx ON public.posts USING btree (citation_count DESC NULLS LAST);

-- ===== 4. 함수 =====
CREATE OR REPLACE FUNCTION public.check_invite_code()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  submitted_code text;
begin
  submitted_code := new.raw_user_meta_data->>'invite_code';

  if submitted_code is null or not exists (
    select 1 from public.invite_codes
    where code = submitted_code and active = true
  ) then
    raise exception 'invalid invite code';
  end if;

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1))
  );
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.set_published_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.status = 'published' and (old.status is distinct from 'published') then
    new.published_at = now();
  end if;
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$
;

-- ===== 5. 트리거 (자동 규칙) =====
CREATE TRIGGER set_comments_updated_at BEFORE UPDATE ON public.comments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_posts_published_at BEFORE UPDATE ON public.posts FOR EACH ROW EXECUTE FUNCTION set_published_at();
CREATE TRIGGER set_posts_updated_at BEFORE UPDATE ON public.posts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
CREATE TRIGGER on_auth_user_created_check_code BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION check_invite_code();

-- ===== 6. 보안 규칙 (RLS) =====
alter table public.comments enable row level security;
alter table public.figures enable row level security;
alter table public.invite_codes enable row level security;
alter table public.post_tags enable row level security;
alter table public.posts enable row level security;
alter table public.profiles enable row level security;
alter table public.tags enable row level security;
create policy "authenticated users can write comments" on public.comments as PERMISSIVE for INSERT to authenticated with check ((auth.uid() = author_id));
create policy "comments are viewable by everyone" on public.comments as PERMISSIVE for SELECT to anon, authenticated using (true);
create policy "users can delete own comments" on public.comments as PERMISSIVE for DELETE to authenticated using ((auth.uid() = author_id));
create policy "users can edit own comments" on public.comments as PERMISSIVE for UPDATE to authenticated using ((auth.uid() = author_id)) with check ((auth.uid() = author_id));
create policy "authenticated users can create figures" on public.figures as PERMISSIVE for INSERT to authenticated with check ((auth.uid() = created_by));
create policy "authenticated users can update figures" on public.figures as PERMISSIVE for UPDATE to authenticated using (true) with check (true);
create policy "figures are viewable by everyone" on public.figures as PERMISSIVE for SELECT to anon, authenticated using (true);
create policy "authors can add tags to own posts" on public.post_tags as PERMISSIVE for INSERT to authenticated with check ((EXISTS ( SELECT 1
   FROM posts
  WHERE ((posts.id = post_tags.post_id) AND (posts.author_id = auth.uid())))));
create policy "authors can remove tags from own posts" on public.post_tags as PERMISSIVE for DELETE to authenticated using ((EXISTS ( SELECT 1
   FROM posts
  WHERE ((posts.id = post_tags.post_id) AND (posts.author_id = auth.uid())))));
create policy "post tags are viewable by everyone" on public.post_tags as PERMISSIVE for SELECT to anon, authenticated using (true);
create policy "authenticated users can create posts" on public.posts as PERMISSIVE for INSERT to authenticated with check ((auth.uid() = author_id));
create policy "authors can view own posts" on public.posts as PERMISSIVE for SELECT to authenticated using ((auth.uid() = author_id));
create policy "published posts are viewable by everyone" on public.posts as PERMISSIVE for SELECT to anon, authenticated using ((status = 'published'::text));
create policy "users can delete own posts" on public.posts as PERMISSIVE for DELETE to authenticated using ((auth.uid() = author_id));
create policy "users can update own posts" on public.posts as PERMISSIVE for UPDATE to authenticated using ((auth.uid() = author_id)) with check ((auth.uid() = author_id));
create policy "profiles are viewable by everyone" on public.profiles as PERMISSIVE for SELECT to anon, authenticated using (true);
create policy "users can update own profile" on public.profiles as PERMISSIVE for UPDATE to authenticated using ((auth.uid() = id));
create policy "tags are viewable by everyone" on public.tags as PERMISSIVE for SELECT to anon, authenticated using (true);