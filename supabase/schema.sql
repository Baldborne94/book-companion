-- Book Companion — schema per la sincronizzazione multi-dispositivo.
-- Esegui questo file una volta sola nel SQL Editor del tuo progetto Supabase.
--
-- GIA' INSTALLATO? Aggiornalo con queste due righe:
--   alter table public.books
--     add column if not exists genre text not null default '',
--     add column if not exists saga  text not null default '',
--     add column if not exists saga_order int;
--   alter table public.books alter column rating type real;   -- mezze stelle
--   alter table public.books
--     add column if not exists started_at  bigint not null default 0,
--     add column if not exists finished_at bigint not null default 0;
--   alter table public.books add column if not exists impronta text;  -- doppioni
--   alter table public.books add column if not exists fav boolean not null default false;  -- cuore dei preferiti
--   alter table public.prefs add column if not exists glossari jsonb not null default '{}'::jsonb;
--   alter table public.prefs add column if not exists racconti jsonb not null default '[]'::jsonb;
--   alter table public.prefs add column if not exists tempo jsonb not null default '{}'::jsonb;      -- tempo di lettura
--   alter table public.prefs add column if not exists obiettivi jsonb not null default '{}'::jsonb;  -- obiettivo dell'anno
--   alter table public.prefs add column if not exists quaderno jsonb not null default '[]'::jsonb;   -- il quaderno delle parole
--   alter table public.prefs add column if not exists da_prendere jsonb not null default '[]'::jsonb; -- i libri da prendere
--   alter table public.prefs add column if not exists raccolte_fav jsonb not null default '[]'::jsonb; -- il cuore delle raccolte
--   alter table public.books alter column saga_order type real;  -- numero di collana coi decimali (2.5 = la novella)
--   alter table public.books add column if not exists saga_tolta boolean not null default false;  -- la saga tolta a mano
--   alter table public.books add column if not exists file_tolto boolean not null default false;  -- l'ebook tolto a mano
--   alter table public.books add column if not exists tipo text;  -- fumetto o manga, scelto nella scheda
--   alter table public.books add column if not exists parte text not null default '';  -- la parte dentro la serie
--   alter table public.books add column if not exists scheda_at bigint not null default 0;  -- l'ora della scheda
--   alter table public.books add column if not exists lettura_at bigint not null default 0;  -- l'ora della lettura
-- Senza, l'app sincronizza comunque tutto il resto: rinuncia solo al
-- campo mancante e lo tiene in locale. Dopo la migrazione i libri gia'
-- salvati si ricaricano da soli alla prima sincronizzazione.

create table if not exists public.books (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  author text not null default '',
  series text not null default '',
  genre text not null default '',
  saga text not null default '',
  -- coi decimali: Calibre scrive 2.5 per la novella fra il secondo e il
  -- terzo, e un `int` la rifiuterebbe insieme a tutta la sincronizzazione
  saga_order real,
  file_type text not null default 'epub',
  added_at bigint not null default 0,
  rating real not null default 0,
  notes text not null default '',
  status text not null default 'unread',
  started_at bigint not null default 0,
  finished_at bigint not null default 0,
  progress double precision not null default 0,
  cfi text,
  marks jsonb not null default '[]'::jsonb,
  highlights jsonb not null default '[]'::jsonb,
  music jsonb,
  file_ext text,
  deleted boolean not null default false,
  updated_at bigint not null default 0,
  -- l'impronta SHA-256 dei byte del file: e' quella che riconosce lo stesso
  -- file importato due volte. Senza questa colonna il doppione fra due
  -- dispositivi si puo' solo segnalare per titolo e autore, non saltare.
  impronta text,
  -- il cuore dei preferiti: una scelta del lettore, non una soglia di stelle
  fav boolean not null default false,
  -- LA SAGA TOLTA A MANO: un libro senza saga perche' il lettore gliel'ha
  -- tolta e uno senza saga perche' nessuno gliel'ha mai data sono lo stesso
  -- record, e le cinque strade della saga guardano proprio quello. Senza
  -- questa colonna l'altro dispositivo la rimette al primo giro.
  saga_tolta boolean not null default false,
  -- L'EBOOK TOLTO A MANO: «tengo la scheda, il file no». Senza questa
  -- colonna l'altro dispositivo rispedirebbe i byte nel secchio al primo
  -- giro, e la nuvoletta tornerebbe a offrire uno scaricamento che il
  -- lettore aveva appena rifiutato.
  file_tolto boolean not null default false,
  -- FUMETTO O MANGA, scelto nella scheda: un manga e un fumetto sono tutt'e
  -- due CBZ, e a dirli diversi e' il lettore. Vuoto = decide l'app.
  tipo text,
  -- LA PARTE DENTRO LA SERIE, scelta dal lettore nella scheda o con la
  -- terza cartella del disco: il sotto-ripiano in cui sta il libro
  parte text not null default '',
  -- L'ORA DELLA SCHEDA (titolo, saga, voto, note…), separata da
  -- `updated_at`, che si muove anche leggendo: senza, la lettura di un
  -- dispositivo si portava via la saga scritta sull'altro.
  scheda_at bigint not null default 0,
  -- E L'ORA DELLA LETTURA (stato, date, progresso, punto), per la stessa
  -- ragione al contrario: una scheda cambiata su un dispositivo si portava
  -- via la lettura fatta sull'altro.
  lettura_at bigint not null default 0
);

-- per i database gia' creati: `create table if not exists` non aggiunge le
-- colonne nuove
alter table public.books add column if not exists impronta text;
alter table public.books add column if not exists fav boolean not null default false;
alter table public.books add column if not exists saga_tolta boolean not null default false;
alter table public.books add column if not exists file_tolto boolean not null default false;
alter table public.books add column if not exists tipo text;
alter table public.books add column if not exists parte text not null default '';
alter table public.books add column if not exists scheda_at bigint not null default 0;
alter table public.books add column if not exists lettura_at bigint not null default 0;
-- e il numero di collana regge i decimali (su una colonna gia' `real` non fa niente)
alter table public.books alter column saga_order type real;

create index if not exists books_user_idx on public.books(user_id);
alter table public.books enable row level security;

drop policy if exists "books sono solo miei" on public.books;
create policy "books sono solo miei" on public.books
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reader jsonb,
  music_favs jsonb not null default '[]'::jsonb,
  music_lists jsonb not null default '[]'::jsonb,
  -- i termini che il lettore ha scritto nel suo glossario, raccolti per
  -- saga: la chiave e' la saga, non il singolo volume, quindi stanno qui
  -- e non con i libri
  glossari jsonb not null default '{}'::jsonb,
  -- i racconti delle antologie che il lettore ha spuntato nel cammino:
  -- non sono file e non hanno uno stato, quindi la spunta e' l'unico
  -- segno che dice «questa l'ho letta» (chiave: titolo__autore)
  racconti jsonb not null default '[]'::jsonb,
  -- il tempo di lettura: dispositivo -> giorno -> secondi. Ogni dispositivo
  -- scrive solo nel suo cassetto, e la fusione e' un'unione
  tempo jsonb not null default '{}'::jsonb,
  -- l'obiettivo di libri per anno: anno -> { n, t }
  obiettivi jsonb not null default '{}'::jsonb,
  -- il quaderno delle parole: una voce per parola, con lapidi, fuse per ora
  quaderno jsonb not null default '[]'::jsonb,
  -- i libri da prendere: le voci della lista, gli scarti delle proposte e
  -- le lapidi, fuse per ora come il quaderno
  da_prendere jsonb not null default '[]'::jsonb,
  -- il cuore delle raccolte (saghe e autori): una voce per raccolta, con
  -- la sua ora e la lapide quando il cuore si toglie
  raccolte_fav jsonb not null default '[]'::jsonb,
  last_opened text,
  updated_at bigint not null default 0
);

-- per i database gia' creati: `create table if not exists` non aggiunge le
-- colonne nuove, e senza questa riga le raccolte non salirebbero mai
alter table public.prefs add column if not exists music_lists jsonb not null default '[]'::jsonb;
alter table public.prefs add column if not exists glossari jsonb not null default '{}'::jsonb;
alter table public.prefs add column if not exists racconti jsonb not null default '[]'::jsonb;
alter table public.prefs add column if not exists tempo jsonb not null default '{}'::jsonb;
alter table public.prefs add column if not exists obiettivi jsonb not null default '{}'::jsonb;
alter table public.prefs add column if not exists quaderno jsonb not null default '[]'::jsonb;
alter table public.prefs add column if not exists da_prendere jsonb not null default '[]'::jsonb;
alter table public.prefs add column if not exists raccolte_fav jsonb not null default '[]'::jsonb;

alter table public.prefs enable row level security;

drop policy if exists "prefs sono solo mie" on public.prefs;
create policy "prefs sono solo mie" on public.prefs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public)
values ('books', 'books', false)
on conflict (id) do nothing;

drop policy if exists "file miei: leggo" on storage.objects;
create policy "file miei: leggo" on storage.objects
  for select using (bucket_id = 'books' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "file miei: carico" on storage.objects;
create policy "file miei: carico" on storage.objects
  for insert with check (bucket_id = 'books' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "file miei: aggiorno" on storage.objects;
create policy "file miei: aggiorno" on storage.objects
  for update using (bucket_id = 'books' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "file miei: elimino" on storage.objects;
create policy "file miei: elimino" on storage.objects
  for delete using (bucket_id = 'books' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================================
-- IL PERMESSO DI GOOGLE DRIVE A LUNGO TERMINE non serve piu': Google Drive
-- e' uscito dall'app. L'app toglie da sola la riga di chi entra; qui si
-- toglie la tabella. Idempotente: si puo' rieseguire.
-- ============================================================================
drop table if exists public.google_refresh;

-- ============================================================================
-- IL PUNTO DI LETTURA CONDIVISO CON KOREADER (chiesto dal lettore: «sì vai,
-- prepara il punto di lettura condiviso»). Il Kindle parla il protocollo della
-- sincronizzazione di KOReader (kosync) con la porta di casa del NAS
-- (nginx.conf, 8099), che lo traduce in queste funzioni; l'app legge e scrive
-- le stesse righe come ogni altra tabella (lib/kosync.js). Rieseguibile.
-- ============================================================================

-- l'utente che il lettore scrive in KOReader, scelto nell'app: la chiave e'
-- l'md5 della password, come la manda KOReader (la password non viaggia)
create table if not exists public.kosync_utenti (
  user_id uuid primary key references auth.users(id) on delete cascade,
  utente text not null unique,
  chiave text not null
);
alter table public.kosync_utenti enable row level security;
drop policy if exists "kosync: il mio utente" on public.kosync_utenti;
create policy "kosync: il mio utente" on public.kosync_utenti
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- di quale libro e' un documento di KOReader: l'impronta del file (l'md5 a
-- campioni che KOReader calcola) la scrive l'app, che il file lo legge sul NAS
create table if not exists public.kosync_documenti (
  user_id uuid not null references auth.users(id) on delete cascade,
  documento text not null,
  libro text not null,
  peso bigint not null default 0,
  primary key (user_id, documento)
);
alter table public.kosync_documenti enable row level security;
drop policy if exists "kosync: i miei documenti" on public.kosync_documenti;
create policy "kosync: i miei documenti" on public.kosync_documenti
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- l'ultimo punto di ogni documento, chiunque l'abbia scritto (il Kindle o
-- l'app). L'ora e' sempre quella del database: due orologi non si confrontano
create table if not exists public.kosync_progressi (
  user_id uuid not null references auth.users(id) on delete cascade,
  documento text not null,
  progresso text not null default '',
  percentuale double precision not null default 0,
  dispositivo text not null default '',
  dispositivo_id text not null default '',
  ora bigint not null default 0,
  primary key (user_id, documento)
);
alter table public.kosync_progressi enable row level security;
drop policy if exists "kosync: i miei punti" on public.kosync_progressi;
create policy "kosync: i miei punti" on public.kosync_progressi
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.kosync_ora() returns trigger
language plpgsql as $$
begin
  new.ora := floor(extract(epoch from clock_timestamp()))::bigint;
  return new;
end $$;
drop trigger if exists kosync_ora on public.kosync_progressi;
create trigger kosync_ora before insert or update on public.kosync_progressi
  for each row execute function public.kosync_ora();

-- Ora della lettura distinta dalla ricezione. Il controllo sotto lock
-- protegge anche due upsert che hanno letto la stessa versione precedente.
alter table public.kosync_progressi add column if not exists modifica_ms bigint;
create or replace function public.kosync_conflitto() returns trigger
language plpgsql set search_path = public as $$
declare
  adesso bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  if new.dispositivo_id not like 'bc:%' or new.modifica_ms is null then
    new.modifica_ms := adesso;
  else
    new.modifica_ms := least(new.modifica_ms, adesso);
    if tg_op = 'UPDATE' and new.modifica_ms < coalesce(old.modifica_ms, old.ora * 1000) then
      return null;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists kosync_conflitto on public.kosync_progressi;
create trigger kosync_conflitto before insert or update on public.kosync_progressi
  for each row execute function public.kosync_conflitto();

-- chi bussa: le intestazioni x-auth-user e x-auth-key di KOReader, che
-- PostgREST passa in request.headers
create or replace function public.kosync_chi() returns uuid
language sql stable security definer set search_path = public as $$
  select user_id from public.kosync_utenti
  where utente = current_setting('request.headers', true)::json->>'x-auth-user'
    and chiave = current_setting('request.headers', true)::json->>'x-auth-key'
$$;
revoke all on function public.kosync_chi() from public, anon, authenticated;

-- GET /users/auth
create or replace function public.kosync_auth() returns json
language plpgsql security definer set search_path = public as $$
begin
  if public.kosync_chi() is null then
    perform set_config('response.status', '401', true);
    return json_build_object('message', 'Utente o password sbagliati');
  end if;
  return json_build_object('authorized', 'OK');
end $$;

-- GET /syncs/progress/<documento>: {} se non c'e' ancora un punto
create or replace function public.kosync_get(document text) returns json
language plpgsql security definer set search_path = public as $$
declare
  chi uuid := public.kosync_chi();
  r public.kosync_progressi;
begin
  if chi is null then
    perform set_config('response.status', '401', true);
    return json_build_object('message', 'Utente o password sbagliati');
  end if;
  select * into r from public.kosync_progressi p where p.user_id = chi and p.documento = document;
  if not found then return '{}'::json; end if;
  return json_build_object('document', r.documento, 'progress', r.progresso, 'percentage', r.percentuale,
    'device', r.dispositivo, 'device_id', r.dispositivo_id, 'timestamp', r.ora);
end $$;

-- PUT /syncs/progress: il corpo intero (un solo parametro json senza nome),
-- cosi' un campo nuovo di KOReader non rompe la chiamata
create or replace function public.kosync_put(json) returns json
language plpgsql security definer set search_path = public as $$
declare
  chi uuid := public.kosync_chi();
  d json := $1;
  r public.kosync_progressi;
begin
  if chi is null then
    perform set_config('response.status', '401', true);
    return json_build_object('message', 'Utente o password sbagliati');
  end if;
  if coalesce(d->>'document', '') = '' or d->>'percentage' is null then
    perform set_config('response.status', '400', true);
    return json_build_object('message', 'Manca il documento o la percentuale');
  end if;
  insert into public.kosync_progressi as p (user_id, documento, progresso, percentuale, dispositivo, dispositivo_id)
  values (chi, d->>'document', coalesce(d->>'progress', ''), (d->>'percentage')::double precision,
          coalesce(d->>'device', ''), coalesce(d->>'device_id', ''))
  on conflict (user_id, documento) do update set
    progresso = excluded.progresso, percentuale = excluded.percentuale,
    dispositivo = excluded.dispositivo, dispositivo_id = excluded.dispositivo_id
  -- KOReader rimanda anche vecchie posizioni offline alla riconnessione.
  -- Conserva il punto dell'app finché il lettore non lo ha accettato.
  where p.dispositivo_id not like 'bc:%' or excluded.percentuale > p.percentuale
     or exists (
       select 1 from public.kosync_documenti m
       join public.kosync_ricevute v on v.user_id=m.user_id and v.libro::text=m.libro
       where m.user_id=chi and m.documento=p.documento
         and v.posizione >= to_timestamp(p.ora)
         and v.percentuale=p.percentuale
     )
  returning * into r;
  if not found then
    select * into r from public.kosync_progressi where user_id=chi and documento=d->>'document';
  end if;
  return json_build_object('document', r.documento, 'timestamp', r.ora);
end $$;

grant execute on function public.kosync_auth() to anon;
grant execute on function public.kosync_get(text) to anon;
grant execute on function public.kosync_put(json) to anon;

-- ============================================================================
-- LE EVIDENZIAZIONI E LE PAROLE DEL KINDLE (chiesto dal lettore: «sincronizzare
-- anche le evidenziazioni e le parole del dizionario»). Le manda il plugin
-- dell'app per KOReader (kindle/bookcompanion.koplugin) sulla stessa porta
-- 8099, con l'utente e la chiave del punto di lettura; l'app le legge come ogni
-- altra tabella (lib/noteKindle.js). Si manda lo STATO, mai una mossa: tutte le
-- evidenziazioni di un documento, tutte le parole del Kindle. Rieseguibile.
-- ============================================================================
create table if not exists public.kosync_note (
  user_id uuid not null references auth.users(id) on delete cascade,
  documento text not null,
  note jsonb not null default '[]'::jsonb,
  ora bigint not null default 0,
  primary key (user_id, documento)
);
alter table public.kosync_note enable row level security;
drop policy if exists "kosync: le mie note" on public.kosync_note;
create policy "kosync: le mie note" on public.kosync_note
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists kosync_ora on public.kosync_note;
create trigger kosync_ora before insert or update on public.kosync_note
  for each row execute function public.kosync_ora();

create table if not exists public.kosync_parole (
  user_id uuid primary key references auth.users(id) on delete cascade,
  parole jsonb not null default '[]'::jsonb,
  titoli jsonb not null default '{}'::jsonb,
  ora bigint not null default 0
);
alter table public.kosync_parole enable row level security;
drop policy if exists "kosync: le mie parole" on public.kosync_parole;
create policy "kosync: le mie parole" on public.kosync_parole
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists kosync_ora on public.kosync_parole;
create trigger kosync_ora before insert or update on public.kosync_parole
  for each row execute function public.kosync_ora();

-- Conferme esplicite del plugin. Una GET del catalogo non prova la consegna.
create table if not exists public.kosync_ricevute (
  user_id uuid not null references auth.users(id) on delete cascade,
  libro uuid not null references public.books(id) on delete cascade,
  ricevuto timestamptz not null default now(),
  posizione timestamptz,
  percentuale double precision,
  primary key(user_id, libro)
);
alter table public.kosync_ricevute enable row level security;
drop policy if exists "ricevute proprie" on public.kosync_ricevute;
create policy "ricevute proprie" on public.kosync_ricevute for select using (auth.uid() = user_id);
grant select on public.kosync_ricevute to authenticated;

create or replace function public.kosync_ricevute_put(json) returns json
language plpgsql security definer set search_path = public as $$
declare
  chi uuid := public.kosync_chi();
begin
  if chi is null then
    perform set_config('response.status','401',true);
    return json_build_object('ok',false);
  end if;
  insert into public.kosync_ricevute as r(user_id,libro,posizione,percentuale)
  select distinct on (b.id) chi,b.id,
    case when p.documento is not null then now() end,p.percentuale
  from json_to_recordset($1->'eventi') e(libro text, documento text, progresso text)
  left join public.kosync_documenti d on d.user_id=chi and d.documento=e.documento
  join public.books b on b.user_id=chi and b.id::text=coalesce(d.libro,e.libro)
  left join public.kosync_progressi p on p.user_id=chi and p.documento=d.documento
    and p.progresso=e.progresso and p.dispositivo_id like 'bc:%'
  order by b.id,p.ora desc nulls last
  on conflict(user_id,libro) do update set ricevuto=now(),
    posizione=coalesce(excluded.posizione,r.posizione),
    percentuale=coalesce(excluded.percentuale,r.percentuale);
  return json_build_object('ok',true);
end $$;
revoke all on function public.kosync_ricevute_put(json) from public;
grant execute on function public.kosync_ricevute_put(json) to anon;

-- PUT /bookcompanion/note: { document, annotations: [...] }
create or replace function public.kosync_note_put(json) returns json
language plpgsql security definer set search_path = public as $$
declare
  chi uuid := public.kosync_chi();
  d json := $1;
begin
  if chi is null then
    perform set_config('response.status', '401', true);
    return json_build_object('message', 'Utente o password sbagliati');
  end if;
  if coalesce(d->>'document', '') = '' or json_typeof(d->'annotations') is distinct from 'array' then
    perform set_config('response.status', '400', true);
    return json_build_object('message', 'Manca il documento o le evidenziazioni');
  end if;
  insert into public.kosync_note as n (user_id, documento, note)
  values (chi, d->>'document', (d->'annotations')::jsonb)
  on conflict (user_id, documento) do update set note = excluded.note;
  return json_build_object('document', d->>'document', 'n', json_array_length(d->'annotations'));
end $$;

-- PUT /bookcompanion/parole: { words: [...], titles: { titolo: documento } }
create or replace function public.kosync_parole_put(json) returns json
language plpgsql security definer set search_path = public as $$
declare
  chi uuid := public.kosync_chi();
  d json := $1;
begin
  if chi is null then
    perform set_config('response.status', '401', true);
    return json_build_object('message', 'Utente o password sbagliati');
  end if;
  if json_typeof(d->'words') is distinct from 'array' then
    perform set_config('response.status', '400', true);
    return json_build_object('message', 'Mancano le parole');
  end if;
  insert into public.kosync_parole as p (user_id, parole, titoli)
  values (chi, (d->'words')::jsonb, coalesce((d->'titles')::jsonb, '{}'::jsonb))
  on conflict (user_id) do update set parole = excluded.parole, titoli = excluded.titoli;
  return json_build_object('n', json_array_length(d->'words'));
end $$;

grant execute on function public.kosync_note_put(json) to anon;
grant execute on function public.kosync_parole_put(json) to anon;

-- IL TEMPO LETTO SUL KINDLE (chiesto dal lettore: il tempo delle statistiche di
-- KOReader nelle statistiche dell'app). Lo manda lo stesso plugin, con lo stesso
-- utente e la stessa chiave: lo STATO intero di un Kindle, le sue ore di
-- lettura ({ inizio dell'ora: secondi }), una riga per Kindle (il dispositivo
-- di KOReader). L'app lo legge come un cassetto del suo registro
-- (lib/tempoKindle.js). Rieseguibile.
create table if not exists public.kosync_tempo (
  user_id uuid not null references auth.users(id) on delete cascade,
  dispositivo text not null,
  nome text not null default '',
  ore jsonb not null default '{}'::jsonb,
  ora bigint not null default 0,
  primary key (user_id, dispositivo)
);
alter table public.kosync_tempo enable row level security;
drop policy if exists "kosync: il mio tempo" on public.kosync_tempo;
create policy "kosync: il mio tempo" on public.kosync_tempo
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop trigger if exists kosync_ora on public.kosync_tempo;
create trigger kosync_ora before insert or update on public.kosync_tempo
  for each row execute function public.kosync_ora();

-- PUT /bookcompanion/tempo: { device_id, device, hours: { "<secondi>": secondi } }
create or replace function public.kosync_tempo_put(json) returns json
language plpgsql security definer set search_path = public as $$
declare
  chi uuid := public.kosync_chi();
  d json := $1;
begin
  if chi is null then
    perform set_config('response.status', '401', true);
    return json_build_object('message', 'Utente o password sbagliati');
  end if;
  if coalesce(d->>'device_id', '') = '' or json_typeof(d->'hours') is distinct from 'object' then
    perform set_config('response.status', '400', true);
    return json_build_object('message', 'Manca il dispositivo o le ore');
  end if;
  insert into public.kosync_tempo as t (user_id, dispositivo, nome, ore)
  values (chi, d->>'device_id', coalesce(d->>'device', ''), (d->'hours')::jsonb)
  on conflict (user_id, dispositivo) do update set nome = excluded.nome, ore = excluded.ore;
  return json_build_object('device_id', d->>'device_id');
end $$;

grant execute on function public.kosync_tempo_put(json) to anon;

-- PostgREST rilegge lo schema: le funzioni nuove rispondono subito
notify pgrst, 'reload schema';
