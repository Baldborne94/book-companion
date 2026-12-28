local M = {}
local json = require("rapidjson")
local sha = require("ffi/sha2").sha256
local function chiave(testo)
    return sha((testo:lower():gsub("[^a-z0-9]", ""))):sub(1,24)
end

function M.valido(doc)
    return type(doc)=="string" and #doc==32 and not doc:find("[^a-f0-9]")
end

function M.leggi(corpo,doc)
    if not M.valido(doc) or type(corpo)~="string" or #corpo>2000000 then return end
    local ok, a = pcall(json.decode,corpo)
    if ok and type(a)=="table" and a.versione==1 and a.documento==doc and
       type(a.frasi)=="table" and type(a.nomi)=="table" and type(a.volumi)=="table" then return a end
end

-- Anche da offline il catalogo locale può essere più recente del riepilogo.
-- Una raccolta esclusa, riordinata o riaperta non deve trapelare dalla cache.
function M.filtra(a,ind)
    local attuale = ind and ind.perDocumento[a.documento]
    if not attuale or attuale.id~=a.id then return end
    local volumi = {}
    local function nome(s) return type(s)=="string" and s or "" end
    for _,v in ipairs(a.volumi) do
        local b = ind.perId[v.id]
        if b and b.stato=="read" and b.id~=a.id and nome(b.saga)~="" and b.saga==attuale.saga
           and nome(b.serie)==nome(attuale.serie) and b.ordine==v.ordine
           and tonumber(b.ordine) and b.ordine>0 and b.ordine<(tonumber(attuale.ordine) or 0) then
            volumi[#volumi+1]=v
        end
    end
    a.volumi=volumi
    return a
end

function M.saga(a)
    local righe={}
    for _,v in ipairs(a.volumi) do
        righe[#righe+1]=v.ordine..". "..v.titolo.."\n"..table.concat(v.sintesi,"… ")
    end
    if #righe==0 then righe[1]="Nessun volume precedente completato con testo disponibile." end
    if (tonumber(a.esclusi) or 0)>0 then righe[#righe+1]="Volumi senza testo disponibile: "..a.esclusi end
    return table.concat(righe,"\n\n")
end

local function aggiungi(indice,nome,fonte,frase)
    local voce=indice[nome] or {testi={},fonti={}}
    indice[nome]=voce
    if voce.fonti[fonte] or #voce.testi>=32 then return end
    voce.fonti[fonte]=true
    voce.testi[#voce.testi+1]=fonte.." · "..frase
end

function M.indice(a)
    local indice={}
    for _,v in ipairs(a and a.volumi or {}) do
        for nome,frase in pairs(v.indice) do aggiungi(indice,nome,v.ordine..". "..v.titolo,frase) end
    end
    return indice
end

function M.pagine(a,blocco,indice)
    local migliore
    for _,p in ipairs(blocco) do
        for f in p.testo:gmatch("[^%.!?]+[%.!?]") do
            if #f>=25 and #f<=420 then
                if not migliore and a and a.frasi[chiave(f)] then migliore="p. "..p.n.." · "..f end
                if indice then
                    for n in f:gmatch("%u%l%l%l+") do
                        if indice[n] or (a and a.nomi[chiave(n)]) then
                            aggiungi(indice,n,"p. "..p.n,f)
                        end
                    end
                end
            end
        end
    end
    return migliore
end

function M.voce(indice,nome)
    local voce=indice[nome]
    local altri, visti={},{}
    for _,testo in ipairs(voce.testi) do
        for n in testo:gmatch("%u%l%l%l+") do
            if n~=nome and indice[n] and not visti[n] then
                visti[n]=true
                altri[#altri+1]=n
            end
        end
    end
    table.sort(altri)
    local testo=table.concat(voce.testi,"\n\n")
    if #altri>0 then testo=testo.."\n\nNelle stesse citazioni: "..table.concat(altri,", ") end
    return testo
end

-- Solo evidenziazioni che terminano prima della pagina aperta.
function M.segni(ui,pagina)
    local righe={}
    for _,h in ipairs(ui.annotation and ui.annotation.annotations or {}) do
        if h.drawer and type(h.text)=="string" and h.pos1 then
            local fine
            if type(h.pos1)=="table" then fine=tonumber(h.pos1.page)
            elseif type(h.pos1)=="string" and ui.document.getPageFromXPointer then
                local ok,n=pcall(ui.document.getPageFromXPointer,ui.document,h.pos1)
                if ok then fine=tonumber(n) end
            end
            if fine and fine>0 and fine<pagina then
                righe[#righe+1]="p. "..fine.." · "..h.text
                if #righe==40 then break end
            end
        end
    end
    return table.concat(righe,"\n\n")
end
function M.ia(raw,doc)
    if not M.valido(doc) or type(raw)~="string" or #raw>2000000 then return end
    local ok,a=pcall(json.decode,raw)
    if not ok or type(a)~="table" or a.versione~=1 or type(a.richiesta)~="table" then return end
    local q=a.richiesta
    if q.documento~=doc or type(q.prima)~="number" or q.prima<1 or
       (q.paragrafo~=nil and (type(q.paragrafo)~="number" or q.paragrafo<1 or q.tipo~="epub")) or
       (q.prima==1 and (not q.paragrafo or q.paragrafo<=1)) or
       type(a.punti)~="table" or type(a.volumi)~="table" or type(a.dove)~="string" then return end
    a.documento=doc
    a.id=q.id
    return a
end

function M.limite(ui,tipo)
    local d=ui.document
    if tipo=="epub" and ui.rolling and d.getPageXPointer and d.getCurrentPage then
        local xp=d:getPageXPointer(d:getCurrentPage())
        return tonumber(tostring(xp):match("^/body/DocFragment%[(%d+)%]/body")), tonumber(tostring(xp):match("^/body/DocFragment%[%d+%]/body/p%[(%d+)%]"))
    end
    if (tipo=="pdf" or tipo=="cbz") and not ui.rolling then return ui.view and ui.view.state.page end
end

function M.schede(raw,doc)
    if not M.valido(doc) or type(raw)~="string" or #raw>2000000 then return end
    local ok,a=pcall(json.decode,raw)
    if ok and type(a)=="table" and a.versione==1 and a.documento==doc and
       type(a.id)=="string" and type(a.schede)=="table" then return a end
end

-- Nessun nome, neppure nel menu, prima del controllo della posizione viva.
function M.nome(s) return (s:lower():gsub("’", "'"):gsub("%s+", " "):gsub("^[%s%p]+",""):gsub("[%s%p]+$","")) end
function M.consultabili(a,ind,ui,selezione,azione,domanda)
    local v=a and ind and ind.perDocumento[a.documento]
    local elenco={}
    if not v or v.id~=a.id or v.documento~=a.documento then return elenco end
    local tipo=tostring(v.percorso):lower():match("%.([a-z]+)$")
    if tipo~="epub" and tipo~="pdf" then return elenco end
    local ok,limite,par=pcall(M.limite,ui,tipo)
    if not ok or type(limite)~="number" then return elenco end
    local d=ui.document
    if tipo=="epub" and type(selezione)=="string" and d.getPageFromXPointer then
        local valido,pagina=pcall(d.getPageFromXPointer,d,selezione)
        if valido and pagina==d:getCurrentPage() then
            local f,p=selezione:match("^/body/DocFragment%[(%d+)%]/body/p%[(%d+)%]")
            if tonumber(f)==limite then par=tonumber(p) or par end
        end
    end
    local function letto(c)
        if limite>=c.prima then return true end
        local fine=c.ultimoParagrafo
        return tipo=="epub" and limite==c.prima-1 and par and type(fine)=="number"
            and fine>=1 and fine%1==0 and par>fine
    end
    for _,c in ipairs(a.schede) do
        if type(c)=="table" and (azione~="domanda" or (type(c.domanda)=="string" and c.domanda==domanda)) and (c.azione~="sinossi" or type(c.lingua)=="string") and (c.azione or "chi")==(azione or "chi") and c.tipo==tipo and type(c.prima)=="number" and
           (c.prima>=2 or (c.prima==1 and (azione=="indice" or azione=="sinossi" or azione=="profilo" or azione=="domanda") and type(c.volumi)=="table" and #c.volumi>0)) and c.prima%1==0 and letto(c) and type(c.volumi)=="table" and
           type(c.nome)=="string" and type(c.testo)=="string" then
            local sicura=true
            local totale=0
            for i,b in pairs(c.volumi) do
                totale=totale+1
                local libro=type(b)=="table" and ind.perId[b.id]
                if type(i)~="number" or not libro or not M.valido(b.documento) or
                   libro.documento~=b.documento or type(b.ordine)~="number" then sicura=false end
            end
            if sicura and totale==#c.volumi then
                local copia={id=a.id,documento=a.documento,volumi=c.volumi}
                if M.filtra(copia,ind) and #copia.volumi==totale then
                    local function inserisci(n)
                        if type(n)~="string" then return end
                        local nome=M.nome(n)
                        local old=elenco[nome]
                        if not old or old.prima<c.prima or old.prima==c.prima and
                            (old.ultimoParagrafo or 0)<=(c.ultimoParagrafo or 0) then elenco[nome]=c end
                    end
                    inserisci(c.nome)
                    if (azione=="profilo" or azione=="domanda") and type(c.alias)=="table" then
                        for _,n in ipairs(c.alias) do inserisci(n) end
                    end
                end
            end
        end
    end
    return elenco
end

return M
