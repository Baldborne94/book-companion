const fs=require('fs'), assert=require('assert'), {PGlite}=require('@electric-sql/pglite')
;(async()=>{
let db=new PGlite(), a="10000000-0000-0000-0000-000000000001"
let s=fs.readFileSync('supabase/schema.sql','utf8')
await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);insert into auth.users values('${a}');create function auth.uid() returns uuid language sql as $$ select '${a}'::uuid $$; create table books(id uuid primary key,user_id uuid);insert into books values('${a}','${a}');`)
const sql=s.slice(s.indexOf('create table if not exists public.kosync_utenti'),s.indexOf('-- PUT /bookcompanion/note:'))
await db.exec(sql);await db.exec(sql)
await db.exec(`insert into kosync_utenti values('${a}','test','key');set request.headers='{"x-auth-user":"test","x-auth-key":"key"}';insert into kosync_documenti values('${a}','abc','${a}',0)`)
const app=(p,ms)=>db.exec(`insert into kosync_progressi(user_id,documento,progresso,percentuale,dispositivo_id,modifica_ms) values ('${a}','abc','${p}',${p/100},'bc:pc',${ms}) on conflict(user_id,documento) do update set progresso=excluded.progresso,percentuale=excluded.percentuale,dispositivo_id=excluded.dispositivo_id,modifica_ms=excluded.modifica_ms`)
const kindle=p=>db.query('select kosync_put($1::json)',[JSON.stringify({document:'abc',device_id:'kindle',percentage:p/100,progress:String(p)})])
async function check(p){const row=(await db.query("select * from kosync_progressi")).rows[0];assert.equal(row.progresso,String(p))}
await app(74,200);await app(70,100);await check(74);await kindle(72);await check(74)
await db.query('select kosync_ricevute_put($1::json)',[JSON.stringify({eventi:[{documento:'abc',progresso:'74'}]})])
await kindle(73);await check(73);await app(70,300);await check(73)
await kindle(80);await check(80)
console.log("SQL OK");await db.close()
})().catch(e=>{console.error(e.message,e.where);process.exit(1)})
