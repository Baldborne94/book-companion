-- Esegue il pacchetto OTA vero con le interfacce di KOReader simulate.
local ultimo, tradotto, diz, richiesta, hook, ricerca
local widget = { new=function(_,t) return t end }
for _, k in ipairs({"ui/widget/menu","ui/widget/infomessage","ui/widget/notification","ui/widget/textviewer"}) do package.loaded[k]=widget end
package.loaded["ui/widget/container/widgetcontainer"]={extend=function(_,t) return t end}
package.loaded["ui/uimanager"]={show=function(_,t) ultimo=t end,nextTick=function(_,f) f() end,scheduleIn=function(_,_,f) f() end}
package.loaded["ui/network/manager"]={isConnected=function()return true end,runWhenConnected=function(_,f) f() end}
package.loaded["ui/translator"]={showTranslation=function(_,s,_,_,lingua) assert(lingua=="it") tradotto=s end}
package.loaded["device"]={screen={getWidth=function()return 600 end,getHeight=function()return 800 end}}
package.loaded["datastorage"]={getSettingsDir=function() return "settings" end}
package.loaded["gettext"]=function(s)return s end
package.loaded["util"]={cleanupSelectedText=function(s)return s end}
package.loaded["libs/libkoreader-lfs"]={attributes=function()return 12 end}
for _,k in ipairs({"rapidjson","luasettings","ffi/util","ffi/sha2","logger"}) do package.loaded[k]={} end
package.loaded["ffi/sha2"].sha256=function(s)return s end
local bc=(function()
--BUNDLE
end)()
local max=0
local doc={file="libro.epub", getCurrentPage=function()return 5 end,
    getPageXPointer=function(_,n) max=math.max(max,n) return n end,
    getPrevVisibleWordStart=function(_,n) if n>1 then return n-1 end end,
    getTextFromXPointers=function(_,a,b)
        if b>5 then return "Spoiler: the ending must never be shown." end
        return "Ahriman studies the ancient book on page "..a.."."
    end}
bc.ui={document=doc,rolling={},highlight={addToHighlightDialog=function(_,_,f)hook=f end},
  dictionary={stardictLookup=function(_,q,d) diz=d end,onLookupWord=function(_,q)ricerca=q end}}
local function scegli(s)
    for _,v in ipairs(ultimo.item_table) do
        if v.text:find(s,1,true) then v.callback() return end
    end
    error("manca "..s)
end
bc:collegaAssistente()
local function apri()
    hook({selected_text={text="Ahriman",pos0=3},onClose=function()end}).callback()
end
apri()
assert(not tradotto)
scegli("Definizione")
assert(ricerca=="Ahriman")
apri()
scegli("Traduci con")
assert(tradotto:find("page 1") and tradotto:find("Ahriman"))
apri()
scegli("Enciclopedia")
assert(#diz==2 and diz[1]=="Lexicanum (Book Companion)")
local cerca=bc.oracoloBC
local az
local iniziale=bc.profiloBC
bc.profiloBC=function() az="profilo" end
apri()
scegli("Sinossi e riassunto")
assert(az=="profilo")
bc.profiloBC=iniziale
bc.oracoloBC=cerca
local id=string.rep("a",32)
bc.documento=function()return id end
package.loaded.util.readFromFile=function(f)return f end
local tris=false
local primo={id="p",documento="old",stato="read",ordine=1,saga="S",serie="T"}
package.loaded.rapidjson.decode=function(f)
    if f:match("%.schede$") then
        return {versione=1,id="c",documento=id,schede={
            {tipo="epub",prima=5,nome="Wolf King",azione="sinossi",lingua="en",testo="Synopsis",volumi={}},
            {tipo="epub",prima=5,nome="Wolf King",azione="sinossi",testo="Obsoleta",volumi={}},
            {tipo="epub",prima=5,nome="Canis Vertex",testo="Ritratto",volumi={}},
            {tipo="epub",prima=6,ultimoParagrafo=7,nome="Canis Vertex",testo="Futuro",volumi={}},
            {tipo="epub",prima=3,nome="Altro",testo="Edizione diversa",volumi={{id="p",documento=id,ordine=1}}}}}
    end
    if f:match("%.opus$") then
        return {versione=1,richiesta={documento=id,id="c",tipo="epub",prima=5,paragrafo=3},punti={"Opus"},tris=tris,dove=tris and "Ripresa Opus" or "",sintesiSaga=tris and "Saga Opus" or nil,volumi=tris and {{id="p",documento="old",ordine=1}} or {}}
    end
    if f:match("%.ia$") then
        return {versione=1,richiesta={documento=id,id="c",tipo="epub",prima=5},punti={"Presente"},dove="Qui",sintesiSaga="Spoiler",volumi={
            {id="p",documento="old",ordine=1,titolo="Primo",punti={"Passato"}},
            {id="f",ordine=3,titolo="Spoiler",punti={"Spoiler"}}}}
    end
    if f:find("offline") then
        return {versione=1,id="c",documento=id,nomi={ahriman=true},frasi={},volumi={
            {id="p",ordine=1,titolo="Primo",sintesi={"Inizio"},indice={}},
            {id="f",ordine=3,titolo="Spoiler",sintesi={"Spoiler"},indice={}}}}
    end
    return {libri={primo,{id="c",percorso="a.epub",documento=id,ordine=2,saga="S",serie="T"},
        {id="f",ordine=3,saga="S",serie="T",stato="read"}}}
end
local xp=doc.getPageXPointer
doc.getPageXPointer=function()return "/body/DocFragment[5]/body/p[3]" end
bc:oracoloBC("Wolf King",nil,"sinossi",true)
assert(ultimo.text=="Synopsis")
bc:oracoloBC("Canis Vertex",nil,"sinossi",true)
assert(ultimo.text:find("Nessuna scheda"))
bc:oracoloBC("canis vertex")
assert(ultimo.text=="Ritratto")
doc.getPageFromXPointer=function()return 5 end
bc:oracoloBC("Canis Vertex","/body/DocFragment[5]/body/p[7]/text().2")
assert(ultimo.text=="Ritratto")
bc:oracoloBC("Canis Vertex","/body/DocFragment[5]/body/p[8]/text().2")
assert(ultimo.text=="Futuro")
bc:oracoloBC("Canis Vertex")
assert(ultimo.text=="Ritratto")
doc.getPageFromXPointer=nil
bc:oracoloBC("Altro")
assert(ultimo.text:find("Nessuna scheda"))
doc.getPageXPointer=function()return "/body/DocFragment[4]/body" end
bc:oracoloBC("Canis Vertex")
assert(ultimo.text:find("Nessuna scheda"))
doc.getPageXPointer=function()return "/body/DocFragment[5]/body/p[3]" end
bc:mostraIA(false,true)
assert(ultimo.text=="Opus")
bc:leggiParteBC("recente","auto")
assert(ultimo.text=="Qui")
tris=true
bc:leggiParteBC("recente","auto")
assert(ultimo.text=="Ripresa Opus")
bc:leggiParteBC(true,"auto")
assert(ultimo.text=="Saga Opus")
bc.documento=function()return string.rep("b",32) end
assert(not bc:datiIA(true))
bc.documento=function()return id end
doc.getPageXPointer=function()return "/body/DocFragment[4]/body/p[1]" end
assert(not bc:datiIA(true))
doc.getPageXPointer=function()return "/body/DocFragment[5]/body/p[3]" end
assert(bc:datiIA(true))
primo.stato="reading"
bc:leggiParteBC(true,"opus")
assert(not ultimo.text:find("Saga Opus"))
primo.stato="read"
doc.getPageXPointer=function()return "/body/DocFragment[5]/body/p[2]" end
bc:leggiParteBC("recente","opus")
assert(ultimo.text:find("nascosto"))
tris=false

doc.getPageXPointer=function()return "/body/DocFragment[5]/body/p[2]" end
bc:mostraIA(false,true)
assert(ultimo.text:find("nascosto"))
doc.getPageXPointer=function()return "/body/DocFragment[5]/body/p" end
bc:mostraIA("recente")
assert(ultimo.text=="Qui")
bc:mostraIA(true)
assert(ultimo.text:find("Presente") and ultimo.text:find("Passato") and not ultimo.text:find("Spoiler"))
doc.getPageXPointer=function()return "/body/DocFragment[4]/body/p" end
bc:mostraIA(false)
assert(ultimo.text:find("nascosto"))
local prefs={}
bc.memoria={readSetting=function(_,k)return prefs[k] end,saveSetting=function(_,k,v)prefs[k]=v end,flush=function()end}
bc:assistenteBC()
assert(#ultimo.item_table==6)
scegli("Riassunto del libro")
local datiIA=bc.datiIA
function bc:datiIA(opus)
    doc.getPageXPointer=function()return "/body/DocFragment[4]/body/p" end
    local a,ind,motivo=datiIA(self,opus)
    doc.getPageXPointer=xp
    return a,ind,motivo
end
scegli("Riassunto fino")
bc.datiIA=datiIA
assert(ultimo.text:find("nascosto") and not ultimo.text:find("Ahriman"))
doc.getPageXPointer=function()return "/body/DocFragment[5]/body/p[2]" end
bc:leggiBC("auto")
assert(ultimo.text:find("Presente"))
doc.getPageXPointer=function()return "/body/DocFragment[5]/body/p[3]" end
bc:leggiBC("auto")
assert(ultimo.text=="Opus")
bc:assistenteBC()
scegli("Impostazioni")
scegli("Metodo preferito")
scegli("IA locale")
assert(prefs.metodo_assistente=="ia")
bc:assistenteBC()
scegli("Riassunto del libro")
scegli("Altri metodi")
scegli("richiesto")
assert(ultimo.text=="Opus" and prefs.metodo_assistente=="ia")
package.loaded["ui/uimanager"].unschedule=function()end
bc:assistenteBC()
scegli("Impostazioni")
scegli("Disattiva")
assert(prefs.auto_assistente==false)
doc.getPageXPointer=xp
primo.stato="reading"
bc.ui.annotation={annotations={{drawer=true,pos1={page=4},text="Prima"},{drawer=true,pos1={page=5},text="Spoiler"}}}
bc:ricapitola(nil,"segni")
assert(ultimo.text:find("Prima") and not ultimo.text:find("Spoiler"))
local a={id="a",titolo="Alpha",ordine=2,serie="Serie",saga="Saga",autore="Ada",stato="reading",documento="a1"}
local b={id="b",titolo="Beta",ordine=1,serie="Serie",saga="Saga",autore="Ada",preferito=true,percorso="/libri/test.epub"}
local s={libri={a,b},seguito={a="b"}}
bc.credenziali=function()return {} end
bc.prendiLoScaffale=function()return s end
bc.documento=function()return "a1" end
bc.scarica=function(_,v) richiesta=v[1].id return 1 end
bc:catalogoBC(false)
scegli("Saghe")
scegli("Saga")
assert(ultimo.item_table[1].text=="1. Beta")
bc:catalogoBC(false)
scegli("Preferiti")
assert(#ultimo.item_table==1 and ultimo.item_table[1].text=="Beta")
bc:catalogoBC(false)
scegli("In lettura")
assert(#ultimo.item_table==1 and ultimo.item_table[1].text=="Alpha")
bc:catalogoBC(true)
scegli("Scarica il seguito")
assert(richiesta=="b")
richiesta=nil
bc:prendiVolume({percorso="/libri/%2e%2e/test.epub"})
assert(not richiesta)
bc.ui.rolling=nil
bc.ui.view={state={page=2}}
bc.ui.document={getPageTextBoxes=function(_,n)assert(n==1) return {{{word="A previous sentence in a PDF with text."}}} end}
bc.documento=function()return id end
bc.ui.dictionary.showDict=function() error("voce nascosta") end
local ricadute=0
bc.ui.dictionary.onLookupWord=function() ricadute=ricadute+1 end
bc:collegaDizionarioBC()
local profilo=bc.profiloBC
bc.profiloBC=function(_,nome) az=nome end
bc.ui.dictionary:showDict("Khalophis",{{dict="Fandom 40K (Book Companion)",definition="<i>Voce nascosta</i>"}})
assert(az=="Khalophis")
bc.profiloBC=profilo
bc.oracoloBC=cerca
local spese=0
bc.richiediIA=function() spese=spese+1 end
package.loaded.datastorage.getDataDir=function() return "." end
package.loaded.util.readFromFile=function(f)
    if f:match("fandom.idx$") then return "Ahriman\0"..string.rep("x",8) end
end
bc:fontiBC("chi","Ahriman",nil)
assert(spese==0 and ultimo.item_table[1].text:find("Voce 40K trovata"))
scegli("a pagamento")
assert(spese==1)
local invio
bc.richiediIA=function(_,tipo,nome,pos,q) invio={tipo,nome,q} end
bc:parolaBC({text="Wolf King"})
scegli("Chi è?")
assert(invio[1]=="profilo" and invio[2]=="Wolf King" and not invio[3])
bc:domandeBC("Wolf King")
scegli("Relazioni")
assert(invio[1]=="profilo" and invio[3]:find("rapporti"))
package.loaded.util.readFromFile=function(f)return f end
package.loaded.rapidjson.decode=function(f)
 if f:match("%.profili$") then
    return {versione=1,id="c",documento=id,schede={{nome="Leman Russ",alias={"Wolf King","Russ"},azione="profilo",tipo="pdf",prima=2,volumi={},revisione=2,wiki={"fandom","lexicanum","coppermind","testo non sicuro"},testo="Known"}}}
 end
 return {libri={{id="c",percorso="a.pdf",documento=id,stato="reading"}}}
end
bc:profiloBC("Wolf King",nil,nil,true)
assert(ultimo.text:find("Known") and ultimo.buttons_table and ultimo.text:find("Fandom") and ultimo.text:find("Lexicanum"))
assert(ultimo.text:find("The Coppermind") and not ultimo.text:find("testo non sicuro"))
local chiusa=false
local hl={onClose=function() chiusa=true end}
ultimo={}
assert(bc.ui.dictionary:onLookupWord("Russ",false,nil,hl))
assert(chiusa and ultimo.text:find("Known") and ricadute==0)
bc.ui.dictionary:onLookupWord("Russ",true,nil,hl)
bc.ui.dictionary:onLookupWord("Missing",false,nil,hl)
assert(ricadute==2)
bc.ui.view.state.page=1
bc.ui.dictionary:onLookupWord("Russ",false,nil,hl)
assert(ricadute==3)
bc:profiloBC("Wolf King",nil,nil,true)
assert(not ultimo.text:find("Known"))
print("Assistente KOReader OK")
