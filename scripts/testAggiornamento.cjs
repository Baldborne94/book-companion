const fs=require("fs"),{lua,lauxlib,lualib,to_luastring,to_jsstring}=require("fengari"), L=lauxlib.luaL_newstate();lualib.luaL_openlibs(L)
require("node:child_process").execFileSync(process.platform==="win32"?"py":"python3",["-B","scripts/testRiepiloghi.py"],{stdio:"inherit"})
const src=fs.readFileSync("kindle/bcautopull.koplugin/bc_update.lua","utf8")
const run=`
local files={["plugins/bookcompanion.koplugin/main.lua"]="old"}
local file="plugins/bookcompanion.koplugin/main.lua"
io.open=function(p,m)
if m=="rb" and not files[p] then return nil end
return {read=function()return files[p] end,write=function(_,s)files[p]=s return true end,close=function()return true end}
end
os.rename=function(p,q) files[q]=files[p] return true end
package.loaded["ffi/sha2"]={sha256=function(s)return "hash"..s end}
loadstring=load
local u=(function()
${src}
end)()
local b={formato=1,codice="return 123",sha256="wrong"}
assert(not pcall(u.install,b) and files[file]=="old")
b.sha256="hashreturn 123"
assert(u.install(b) and files[file]=="return 123" and files[file..".previous"]=="old")
assert(not u.install(b))
local sock={settimeout=function()end,connect=function()return true end,send=function()return true end,sni=function()end,dohandshake=function()return true end,close=function()end}
local san="wrong.ts.net"
sock.getpeercertificate=function()return {extensions=function() return {["2.5.29.17"]={dNSName={san}}} end} end
local lines
function sock:receive()return table.remove(lines,1)end
package.loaded.socket={tcp=function()lines={"HTTP/1.1 200 OK","","HTTP/1.0 200 OK","Content-Length: 2","","{}"} return sock end}
package.loaded.ssl={wrap=function(s,c)assert(c.verify=="peer");return s end}
package.loaded.rapidjson={decode=function(s)assert(s=="{}");return b end}
assert(not pcall(u.download,"nas.demo.ts.net"))
san="nas.demo.ts.net"
assert(u.download(san)==b)
files["plugins/bcautopull.koplugin/nas.txt"]=san
local jobs=0
package.loaded["ffi/util"]={runInSubProcess=function(f) jobs=jobs+1; f();return nil end}
package.loaded["ui/uimanager"]={scheduleIn=function() end}
package.loaded.datastorage={getSettingsDir=function()return "settings" end}
package.loaded.logger={warn=function()error("install failed") end,info=function()end}
local sync={settings={custom_server="http://"..san..":8099"}}
u.start(sync)
u.start(sync)
assert(jobs==1 and files["settings/bc_update.time"])
local last=tonumber(files["settings/bc_update.time"])
os.time=function()return last+1799 end
u.start(sync)
assert(jobs==1)
os.time=function()return last+1800 end
u.start(sync)
u.start(sync)
assert(jobs==2 and tonumber(files["settings/bc_update.time"])==last+1800)
print("OTA OK")
`
if(lauxlib.luaL_dostring(L,to_luastring(run))) throw Error(to_jsstring(lua.lua_tostring(L,-1)))
import("./pluginKindle.mjs").then(({aggiornamentoKindle})=>{for(const s of [src,fs.readFileSync("kindle/bcautopull.koplugin/main.lua","utf8"),aggiornamentoKindle().codice]) require('luaparse').parse(s,{luaVersion:'LuaJIT'}); console.log('Lua syntax OK')
const spec=fs.readFileSync("scripts/testAssistente.lua","utf8").replace("--BUNDLE",()=>aggiornamentoKindle().codice)
const sim=lauxlib.luaL_newstate()
lualib.luaL_openlibs(sim)
if(lauxlib.luaL_dostring(sim,to_luastring(spec))) throw Error(to_jsstring(lua.lua_tostring(sim,-1)))
})
