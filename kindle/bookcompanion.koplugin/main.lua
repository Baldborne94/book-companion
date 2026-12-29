--[[
Book Companion per KOReader: manda al NAS di casa le evidenziazioni di ogni
libro e le parole cercate nel dizionario (il Vocabolario di KOReader), e
l'app le prende da li'. Una strada sola, dal Kindle all'app.

Si appoggia alla sincronizzazione della posizione: stesso server, stesso
utente, stessa chiave (il NAS la conosce gia'). Si manda lo STATO, mai una
mossa: tutte le evidenziazioni del libro, tutte le parole; il NAS tiene
l'ultimo, e cio' che e' gia' partito uguale non riparte. E il tempo letto,
dalle statistiche di KOReader (le ore di lettura del Kindle), che l'app conta
nel suo diario.

Quando: alla chiusura del libro, poco dopo un'evidenziazione cambiata, poco
dopo una parola cercata, quando torna la rete; e dal menu, a mano. Senza rete
il libro resta in coda (in bookcompanion.lua) e parte al prossimo giro.

E LO SCAFFALE (src/lib/scaffaleKindle.js, bookcompanion_scaffale.lua): l'app
scrive sul NAS cosa tenere sul Kindle e la raccolta di ogni libro. Il plugin
scarica da solo i libri in lettura e il seguito delle saghe, e il volume dopo
appena finisci quello che hai in mano (senza aspettare l'app); e mette ogni
libro nella collezione della sua raccolta. Toglie solo i libri che ha
scaricato lui, qualche giorno dopo che li hai finiti (l'originale resta sul
NAS); quel che hai messo tu non lo tocca mai.

E I DIZIONARI DEL 40K (src/lib/dizionariKindle.js, bookcompanion_dizionari.lua):
Lexicanum e Fandom scesi nell'app, scritti dall'app come StarDict sul NAS coi
veli di quel che hai letto. Il plugin li prende quando cambiano e li mette
dove KOReader cerca i dizionari; toccando un nome, la voce.
]]
local DataStorage = require("datastorage")
local Device = require("device")
local InfoMessage = require("ui/widget/infomessage")
local LuaSettings = require("luasettings")
local NetworkMgr = require("ui/network/manager")
local Notification = require("ui/widget/notification")
local UIManager = require("ui/uimanager")
local WidgetContainer = require("ui/widget/container/widgetcontainer")
local ffiutil = require("ffi/util")
local T = ffiutil.template
local lfs = require("libs/libkoreader-lfs")
local logger = require("logger")
local md5 = require("ffi/sha2").md5
local util = require("util")
local Offline = require("bookcompanion_offline")
local Aiuto = require("bookcompanion_assistente")
local Dati = require("bookcompanion_dati")
local Scaffale = require("bookcompanion_scaffale")
local Dizionari = require("bookcompanion_dizionari")
local _ = require("gettext")

local ATTESA_NOTE = 10
local ATTESA_PAROLE = 20
local ATTESA_SCAFFALE = 6

local MEMORIA = DataStorage:getSettingsDir() .. "/bookcompanion.lua"
local FILE_SCAFFALE = DataStorage:getSettingsDir() .. "/bookcompanion_scaffale.json"

-- lo scaricamento in corso, uno solo per tutto KOReader: il plugin del libro
-- e quello della biblioteca sono due, e il libro si chiude mentre scarica
local scaricamento = nil
-- e quello dei dizionari, a parte: un dizionario non aspetta un fumetto
local scaricamentoDizionari = nil
-- e quello delle copertine dell'app
local scaricamentoCopertine = nil
-- e la memoria e' una per tutti: due copie dello stesso file, scritte a
-- turno, si cancellavano a vicenda quel che l'altra aveva appena scritto
local memoria = nil
local function laMemoria()
    memoria = memoria or LuaSettings:open(MEMORIA)
    return memoria
end

local BookCompanion = WidgetContainer:extend{
    name = "bookcompanion",
    is_doc_only = false,
}

function BookCompanion:init()
    self.memoria = laMemoria()
    self.manda_note = function() self:preparaNote() self:mandaTutto() end
    self.manda_parole = function() self:mandaTutto() end
    self.offlineBC = function()
        if not self:attivo("auto_assistente") then return end
        if self.ui.document and NetworkMgr:isConnected() then
            self:scaricaOfflineBC(false)
            self:pianifica(self.offlineBC,600)
        end
    end
    self.giro_scaffale = function() self:giroDelloScaffale() end
    self.giro_dizionari = function() self:giroDeiDizionari() end
    if self.ui and self.ui.menu then self.ui.menu:registerToMainMenu(self) end
    -- nella biblioteca (anche appena chiuso un libro) lo scaffale si guarda:
    -- il seguito di un volume appena finito parte da qui
    -- e il tempo dell'ultima lettura: la statistica di KOReader lo scrive
    -- alla chiusura del libro, dopo di noi
    if self.ui and not self.ui.document then
        self:pianifica(self.giro_scaffale, ATTESA_SCAFFALE)
        self:pianifica(self.manda_parole, ATTESA_SCAFFALE)
        self:pianifica(self.giro_dizionari, ATTESA_SCAFFALE * 2)
    end
end

-- il server, l'utente e la chiave della sincronizzazione della posizione:
-- quelli del plugin aperto, se c'e', o quelli salvati
function BookCompanion:credenziali()
    local s = self.ui and self.ui.kosync and self.ui.kosync.settings
    if not (s and s.custom_server and s.username and s.userkey) then
        local f = LuaSettings:open(DataStorage:getSettingsDir() .. "/kosync.lua")
        s = f:readSetting("settings") or {}
    end
    if not (s.custom_server and s.username and s.userkey) then return nil end
    return { server = (s.custom_server:gsub("/+$", "")), utente = s.username, chiave = s.userkey }
end

function BookCompanion:documento()
    local ds = self.ui and self.ui.doc_settings
    return ds and ds:readSetting("partial_md5_checksum")
end

-- le evidenziazioni del libro aperto vanno in coda, se sono cambiate da
-- quelle gia' partite
function BookCompanion:preparaNote()
    local doc = self.ui and self.ui.document
    local documento = self:documento()
    if not (doc and documento and self.ui.annotation) then return end
    local misura = nil
    if self.ui.paging then
        misura = function(pagina)
            local ok, d = pcall(doc.getNativePageDimensions, doc, pagina)
            if ok and d then return d.w, d.h end
        end
    end
    local ok, corpo = pcall(Dati.corpoNote, documento, self.ui.annotation.annotations, misura)
    if not ok then
        logger.warn("Book Companion: le evidenziazioni non si leggono", corpo)
        return
    end
    local mandati = self.memoria:readSetting("mandati") or {}
    local coda = self.memoria:readSetting("coda") or {}
    if mandati[documento] == md5(corpo) then
        coda[documento] = nil
    else
        coda[documento] = corpo
    end
    self.memoria:saveSetting("coda", coda)
    self.memoria:flush()
end

function BookCompanion:ricordaTitolo()
    local documento = self:documento()
    local props = self.ui and self.ui.doc_props
    local titolo = props and props.display_title
    if not (documento and titolo and titolo ~= "") then return end
    local titoli = self.memoria:readSetting("titoli") or {}
    if titoli[titolo] == documento then return end
    titoli[titolo] = documento
    self.memoria:saveSetting("titoli", titoli)
    self.memoria:flush()
end

local function manda(url, corpo, cred)
    local http = require("socket.http")
    local ltn12 = require("ltn12")
    local socket = require("socket")
    local socketutil = require("socketutil")
    local risposta = {}
    socketutil:set_timeout(socketutil.LARGE_BLOCK_TIMEOUT, socketutil.LARGE_TOTAL_TIMEOUT)
    local ok, codice = pcall(function()
        return socket.skip(1, http.request{
            url = url,
            method = "PUT",
            headers = {
                ["Content-Type"] = "application/json",
                ["Content-Length"] = tostring(#corpo),
                ["Accept"] = "application/json",
                ["x-auth-user"] = cred.utente,
                ["x-auth-key"] = cred.chiave,
            },
            source = ltn12.source.string(corpo),
            sink = ltn12.sink.table(risposta),
        })
    end)
    socketutil:reset_timeout()
    if not ok then return nil, tostring(codice) end
    return codice, table.concat(risposta)
end

-- Tutto quel che aspetta: i libri in coda e le parole, se sono cambiate.
-- Torna { libri, parole, errore }.
local function chiaveRicevute(cred)
    return "ricevute_" .. md5(cred.server .. "|" .. cred.utente)
end

local function conferma(mem, cred, evento)
    if not cred or not (evento.documento or evento.libro) then return end
    local chiave = chiaveRicevute(cred)
    local coda = mem:readSetting(chiave) or {}
    local id = evento.documento or evento.libro
    if evento.progresso or not coda[id] then coda[id] = evento end
    mem:saveSetting(chiave, coda)
    mem:flush()
end

local function inviaRicevute(mem, cred)
    local chiave = chiaveRicevute(cred)
    local eventi = {}
    for _, evento in pairs(mem:readSetting(chiave) or {}) do
        eventi[#eventi + 1] = evento
    end
    if #eventi == 0 then return end
    local json = require("rapidjson")
    local codice, testo = manda(cred.server .. "/bookcompanion/ricevute", json.encode({ eventi = json.array(eventi) }), cred)
    if codice == 200 and json.decode(testo).ok then
        mem:saveSetting(chiave, {})
        mem:flush()
    end
end

function BookCompanion:mandaTutto()
    local esito = { libri = 0, parole = nil, errore = nil }
    local cred = self:credenziali()
    if not cred then
        esito.errore = _("Manca il server: imposta prima la sincronizzazione della posizione (Strumenti → Sincronizzare la posizione di lettura).")
        return esito
    end
    if not NetworkMgr:isConnected() then
        esito.errore = _("Niente rete: parte tutto quando torna.")
        return esito
    end
    pcall(inviaRicevute, self.memoria, cred)
    local mandati = self.memoria:readSetting("mandati") or {}
    local coda = self.memoria:readSetting("coda") or {}
    for documento, corpo in pairs(coda) do
        local codice, testo = manda(cred.server .. "/bookcompanion/note", corpo, cred)
        if codice == 200 then
            mandati[documento] = md5(corpo)
            coda[documento] = nil
            esito.libri = esito.libri + 1
        else
            esito.errore = esito.errore or self:fraseErrore(codice, testo)
            if codice ~= 400 then break end
        end
    end
    self.memoria:saveSetting("mandati", mandati)
    self.memoria:saveSetting("coda", coda)

    local parole = Dati.leggiParole(DataStorage:getSettingsDir() .. "/vocabulary_builder.sqlite3")
    local corpo = Dati.corpoParole(parole, self.memoria:readSetting("titoli"))
    local impronta = md5(corpo)
    if not esito.errore and self.memoria:readSetting("parole_mandate") ~= impronta then
        local codice, testo = manda(cred.server .. "/bookcompanion/parole", corpo, cred)
        if codice == 200 then
            self.memoria:saveSetting("parole_mandate", impronta)
            esito.parole = #parole
        else
            esito.errore = self:fraseErrore(codice, testo)
        end
    end
    -- il tempo letto, dalle statistiche di KOReader: lo stato intero del
    -- Kindle, se e' cambiato da quello partito
    if not esito.errore then
        local ore = Dati.leggiOre(DataStorage:getSettingsDir() .. "/statistics.sqlite3")
        local corpoOre = Dati.corpoTempo(ore, G_reader_settings:readSetting("device_id"), Device.model)
        local improntaOre = md5(corpoOre)
        if self.memoria:readSetting("tempo_mandato") ~= improntaOre then
            local codice, testo = manda(cred.server .. "/bookcompanion/tempo", corpoOre, cred)
            if codice == 200 then
                self.memoria:saveSetting("tempo_mandato", improntaOre)
                esito.tempo = true
            elseif codice ~= 404 and codice ~= 405 then
                -- un NAS che non sa ancora del tempo non ferma il resto
                esito.errore = self:fraseErrore(codice, testo)
            end
        end
    end
    if not esito.errore then self.memoria:saveSetting("ultimo", os.time()) end
    self.memoria:flush()
    return esito
end

function BookCompanion:fraseErrore(codice, testo)
    logger.warn("Book Companion: il NAS ha risposto", codice, testo)
    if codice == 401 then return _("Il NAS non riconosce utente e password della sincronizzazione della posizione.") end
    if codice == 404 or codice == 405 then return _("Il NAS non sa ancora ricevere evidenziazioni e parole: aggiornalo (si aggiorna da solo ogni ora).") end
    if not codice then return _("Il NAS non risponde.") end
    return _("Il NAS ha risposto male: ") .. tostring(codice)
end

-- ---------------------------------------------------------------------------
-- LO SCAFFALE

-- acceso salvo che tu l'abbia spento dal menu
function BookCompanion:attivo(chiave)
    return self.memoria:readSetting(chiave) ~= false
end

-- lo scaffale dal NAS, se e' cambiato; senza rete quello dell'ultima volta
function BookCompanion:prendiLoScaffale(cred)
    if cred and NetworkMgr:isConnected() then
        local http = require("socket.http")
        local ltn12 = require("ltn12")
        local socketutil = require("socketutil")
        local corpo = {}
        local intestazioni = { ["Accept"] = "application/json" }
        local quando = self.memoria:readSetting("scaffale_quando")
        if quando and lfs.attributes(FILE_SCAFFALE, "mode") == "file" then intestazioni["If-Modified-Since"] = quando end
        socketutil:set_timeout(socketutil.LARGE_BLOCK_TIMEOUT, socketutil.LARGE_TOTAL_TIMEOUT)
        local ok, codice, risposta = pcall(function()
            local _, c, h = http.request{ url = cred.server .. "/bookcompanion/scaffale", method = "GET", headers = intestazioni, sink = ltn12.sink.table(corpo) }
            return c, h
        end)
        socketutil:reset_timeout()
        if ok and codice == 200 then
            local testo = table.concat(corpo)
            if Scaffale.leggi(testo) then
                local f = io.open(FILE_SCAFFALE, "wb")
                if f then
                    f:write(testo)
                    f:close()
                    self.memoria:saveSetting("scaffale_quando", risposta and risposta["last-modified"] or nil)
                end
            end
        elseif not (ok and codice == 304) then
            logger.warn("Book Companion: lo scaffale non arriva", codice)
        end
    end
    return Scaffale.leggi(util.readFromFile(FILE_SCAFFALE, "rb"))
end

-- dove stanno i libri del Kindle: la cartella dei libri e quella degli
-- scaricamenti, se e' fuori dalla prima
local function radici()
    local fuori = {}
    local casa = G_reader_settings:readSetting("home_dir") or Device.home_dir
    local scarica = G_reader_settings:readSetting("download_dir")
    casa = casa and ffiutil.realpath(casa)
    scarica = scarica and ffiutil.realpath(scarica)
    if casa then fuori[#fuori + 1] = casa end
    if scarica and not (casa and (scarica == casa or scarica:sub(1, #casa + 1) == casa .. "/")) then fuori[#fuori + 1] = scarica end
    return fuori
end

local function cartellaDiArrivo()
    local d = G_reader_settings:readSetting("download_dir") or G_reader_settings:readSetting("home_dir") or Device.home_dir or DataStorage:getDataDir()
    return ffiutil.realpath(d) or d
end

-- i libri che ci sono: file -> { md5, peso }. L'impronta di KOReader si
-- ricorda per file, peso e data: non si rifa' a ogni giro
function BookCompanion:fileDelKindle()
    local prima = self.memoria:readSetting("impronte") or {}
    local adesso, fuori = {}, {}
    local function giro(dir, livello)
        if livello > 8 then return end
        local ok, iter, stato = pcall(lfs.dir, dir)
        if not ok or not iter then return end
        for nome in iter, stato do
            if nome ~= "." and nome ~= ".." and nome:sub(1, 1) ~= "." then
                local percorso = dir .. "/" .. nome
                local a = lfs.attributes(percorso)
                if a and a.mode == "directory" then
                    if not nome:match("%.sdr$") then giro(percorso, livello + 1) end
                elseif a and a.mode == "file" then
                    local est = (nome:match("%.([^.]+)$") or ""):lower()
                    if Scaffale.ESTENSIONI[est] then
                        local c = prima[percorso]
                        local impronta = (c and c.s == a.size and c.m == a.modification) and c.d or util.partialMD5(percorso)
                        adesso[percorso] = { s = a.size, m = a.modification, d = impronta }
                        fuori[percorso] = { md5 = impronta, peso = a.size }
                    end
                end
            end
        end
    end
    for _, r in ipairs(radici()) do giro(r, 0) end
    self.memoria:saveSetting("impronte", adesso)
    return fuori
end

function BookCompanion:mettiNelleCollezioni(trovati, ind)
    local ok, ReadCollection = pcall(require, "readcollection")
    if not ok or not ReadCollection.coll then return 0 end
    ReadCollection:_read()
    local metti, togli, nuove = Scaffale.collezioni(trovati, self.memoria:readSetting("collezioni"))
    local toccate = {}
    for _, t in ipairs(togli) do
        local coll = ReadCollection.coll[t.nome]
        if coll and coll[t.file] then
            coll[t.file] = nil
            toccate[t.nome] = true
        end
    end
    -- le collezioni nate dal plugin: vuote, se ne vanno (una tua resta)
    local nate = self.memoria:readSetting("collezioni_nate") or {}
    for _, m in ipairs(metti) do
        if not ReadCollection.coll[m.nome] then
            ReadCollection:addCollection(m.nome)
            nate[m.nome] = true
        end
        if not ReadCollection.coll[m.nome][m.file] then
            ReadCollection:addItem(m.file, m.nome)
            toccate[m.nome] = true
        end
    end
    -- l'ordine di lettura della raccolta, dove la collezione e' in ordine a mano
    local postoDi = function(item)
        local v = trovati[item.file]
        return v and v.raccolta and tonumber(v.posto) or nil
    end
    for nome in pairs(toccate) do
        if ReadCollection.coll[nome] and not ReadCollection.coll_settings[nome].collate then
            ReadCollection:updateCollectionOrder(nome, Scaffale.ordina(ReadCollection:getOrderedCollection(nome), postoDi))
        end
    end
    for nome in pairs(nate) do
        local coll = ReadCollection.coll[nome]
        if not coll then
            nate[nome] = nil
        elseif next(coll) == nil then
            ReadCollection:removeCollection(nome)
            nate[nome] = nil
            toccate[nome] = true
        end
    end
    if next(toccate) then ReadCollection:write(toccate) end
    self.memoria:saveSetting("collezioni", nuove)
    self.memoria:saveSetting("collezioni_nate", nate)
    local n = 0
    for _ in pairs(toccate) do n = n + 1 end
    return n
end

-- IL GIRO: lo scaffale, i libri che ci sono, le collezioni, e cosa scaricare.
-- `soloCollezioni` dopo uno scaricamento: chi non e' arrivato aspetta il
-- prossimo giro, non riparte subito.
function BookCompanion:giroDelloScaffale(soloCollezioni)
    local esito = { scaffale = false, scarico = 0, collezioni = 0, copertine = 0, tolti = 0 }
    local scarica, colle = self:attivo("scarica_da_solo"), self:attivo("collezioni")
    if not (scarica or colle or self:attivo("copertine")) then return esito end
    local cred = self:credenziali()
    local s = self:prendiLoScaffale(cred)
    if not s then
        self.memoria:flush()
        return esito
    end
    esito.scaffale = true
    local ind = Scaffale.indice(s)
    local trovati, presenti = {}, {}
    for file, info in pairs(self:fileDelKindle()) do
        local v = Scaffale.riconosci(info, ind)
        if v then
            trovati[file] = v
            presenti[v.id] = true
        end
    end
    if colle then
        local ok, n = pcall(self.mettiNelleCollezioni, self, trovati, ind)
        if ok then esito.collezioni = n else logger.warn("Book Companion: le collezioni", n) end
    end
    if self:attivo("copertine") and cred and not scaricamentoCopertine and NetworkMgr:isConnected() then
        local ok, n = pcall(self.mettiLeCopertine, self, trovati, cred)
        if ok then esito.copertine = n else logger.warn("Book Companion: le copertine", n) end
    end
    local scaricati = self.memoria:readSetting("scaricati") or {}
    if self:attivo("togli_finiti") then
        local ok, n = pcall(self.togliIFiniti, self, trovati, scaricati)
        if ok then esito.tolti = n else logger.warn("Book Companion: i finiti", n) end
    end
    local finiti = Scaffale.finitiRimasti(s, self.memoria:readSetting("finiti") or {}, presenti, scaricati, os.time())
    self.memoria:saveSetting("finiti", finiti)
    self.memoria:flush()
    if soloCollezioni or not scarica or scaricamento or not cred or not NetworkMgr:isConnected() then return esito end
    local lista = Scaffale.daScaricare(s, ind, presenti, scaricati, finiti)
    esito.scarico = self:scarica(lista, cred)
    return esito
end

-- I FINITI SE NE VANNO (`Scaffale.finitiDaTogliere`): suo e' il file che il
-- plugin ha scaricato, al nome e nella cartella dove lui scarica; finito come
-- per il seguito (`Scaffale.finito`, dalle impostazioni del libro); tenuto il
-- libro aperto e quello con le evidenziazioni in coda. Si toglie come fa il
-- gestore dei file di KOReader: il file, le sue impostazioni, le collezioni
-- (la cronologia vede da sola che il file non c'e' piu').
function BookCompanion:togliIFiniti(trovati, scaricati)
    local DocSettings = require("docsettings")
    local ReaderUI = require("apps/reader/readerui")
    local dove = cartellaDiArrivo()
    local aperto = ReaderUI.instance and ReaderUI.instance.document and ReaderUI.instance.document.file
    local coda = self.memoria:readSetting("coda") or {}
    local impronte = self.memoria:readSetting("impronte") or {}
    local suo = function(file, v)
        return scaricati[v.id] ~= nil and file == dove .. "/" .. util.getSafeFilename(Scaffale.nomeDelFile(v), dove)
    end
    local finito = function(file)
        local ds = DocSettings:open(file)
        local summary = ds:readSetting("summary")
        return Scaffale.finito(ds:readSetting("percent_finished"), summary and summary.status)
    end
    local tenuto = function(file)
        local d = impronte[file] and impronte[file].d
        return file == aperto or (d ~= nil and coda[d] ~= nil)
    end
    local togli, visti = Scaffale.finitiDaTogliere(trovati, self.memoria:readSetting("finiti_visti"), suo, finito, tenuto, os.time())
    local tolti = {}
    for _, file in ipairs(togli) do
        if os.remove(file) then
            pcall(DocSettings.updateLocation, file)
            pcall(function() require("readcollection"):removeItem(file) end)
            tolti[#tolti + 1] = trovati[file].titolo or Scaffale.nomeDelFile(trovati[file])
        end
    end
    self.memoria:saveSetting("finiti_visti", visti)
    if #tolti > 0 then
        local FileManager = require("apps/filemanager/filemanager")
        if FileManager.instance then pcall(FileManager.instance.onRefresh, FileManager.instance) end
        UIManager:show(Notification:new{
            text = #tolti == 1 and (_("Finito, tolto dal Kindle: ") .. tolti[1]) or T(_("%1 libri finiti tolti dal Kindle"), #tolti),
        })
    end
    return #tolti
end

-- LE COPERTINE DELL'APP (`Scaffale.copertineDaFare`): scaricate in un processo
-- a parte, poi messe come copertina personalizzata di KOReader (la stessa
-- strada di «Imposta copertina» nelle informazioni del libro); il file del
-- libro non si tocca. Una copertina che non arriva intera si riprova al giro dopo.
local function pesoDellaCopertina(file)
    local DocSettings = require("docsettings")
    local c = DocSettings:findCustomCoverFile(file)
    return c and lfs.attributes(c, "size") or nil
end

function BookCompanion:mettiLeCopertine(trovati, cred)
    local fare, nuove = Scaffale.copertineDaFare(trovati, self.memoria:readSetting("copertine"), pesoDellaCopertina)
    self.memoria:saveSetting("copertine", nuove)
    if #fare == 0 then return 0 end
    local dove = DataStorage:getDataDir() .. "/cache/bookcompanion"
    util.makePath(dove)
    local lavori = {}
    for i, f in ipairs(fare) do
        local est = (f.copertina:match("%.(%a+)$") or "jpg"):lower()
        lavori[i] = { url = cred.server .. f.copertina, copertina = f.copertina, libro = f.file, tmp = dove .. "/copertina" .. i .. "." .. est }
    end
    local pid = ffiutil.runInSubProcess(function()
        local http = require("socket.http")
        local ltn12 = require("ltn12")
        local socket = require("socket")
        local socketutil = require("socketutil")
        for _, l in ipairs(lavori) do
            local parte = l.tmp .. ".part"
            local f = io.open(parte, "wb")
            if f then
                socketutil:set_timeout(socketutil.LARGE_BLOCK_TIMEOUT, socketutil.LARGE_TOTAL_TIMEOUT)
                local ok, codice = pcall(function()
                    return socket.skip(1, http.request{ url = l.url, headers = { ["Accept-Encoding"] = "identity" }, sink = ltn12.sink.file(f) })
                end)
                socketutil:reset_timeout()
                if ok and codice == 200 and (lfs.attributes(parte, "size") or 0) > 0 then
                    os.rename(parte, l.tmp)
                else
                    os.remove(parte)
                end
            end
        end
    end)
    if not pid then return 0 end
    scaricamentoCopertine = { pid = pid, lavori = lavori }
    local controlla
    controlla = function()
        if not ffiutil.isSubProcessDone(scaricamentoCopertine.pid) then
            UIManager:scheduleIn(1, controlla)
            return
        end
        local fatto = scaricamentoCopertine
        scaricamentoCopertine = nil
        local DocSettings = require("docsettings")
        local Event = require("ui/event")
        local mem = laMemoria()
        local messe = mem:readSetting("copertine") or {}
        local cambiate = 0
        for _, l in ipairs(fatto.lavori) do
            if lfs.attributes(l.tmp, "mode") == "file" and lfs.attributes(l.libro, "mode") == "file" then
                -- la vecchia del plugin se ne va: con un'altra estensione
                -- resterebbero due copertine, e KOReader ne prende una a caso
                local c = DocSettings:findCustomCoverFile(l.libro)
                if c then os.remove(c) end
                if DocSettings:flushCustomCover(l.libro, l.tmp) then
                    messe[l.libro] = { copertina = l.copertina, peso = pesoDellaCopertina(l.libro) }
                    UIManager:broadcastEvent(Event:new("InvalidateMetadataCache", l.libro))
                    cambiate = cambiate + 1
                end
            end
            os.remove(l.tmp)
        end
        mem:saveSetting("copertine", messe)
        mem:flush()
        if cambiate == 0 then return end
        UIManager:broadcastEvent(Event:new("BookMetadataChanged"))
        local FileManager = require("apps/filemanager/filemanager")
        if FileManager.instance then pcall(FileManager.instance.onRefresh, FileManager.instance) end
    end
    UIManager:scheduleIn(1, controlla)
    return #lavori
end

-- Lo scaricamento in un processo a parte: KOReader resta libero (un fumetto
-- sono decine di mega). Ogni file arriva come «.part» e prende il suo nome
-- solo intero; uno che c'e' gia' con quel nome non si copre.
function BookCompanion:scarica(lista, cred)
    local dove = cartellaDiArrivo()
    local lavori = {}
    for _, v in ipairs(lista) do
        local finale = dove .. "/" .. util.getSafeFilename(Scaffale.nomeDelFile(v), dove)
        if lfs.attributes(finale, "mode") ~= "file" then
            lavori[#lavori + 1] = { url = cred.server .. v.percorso, file = finale, peso = tonumber(v.peso) or 0, id = v.id, titolo = v.titolo or v.file }
        end
    end
    if #lavori == 0 then return 0 end
    local pid = ffiutil.runInSubProcess(function()
        local http = require("socket.http")
        local ltn12 = require("ltn12")
        local socket = require("socket")
        local socketutil = require("socketutil")
        for _, l in ipairs(lavori) do
            local parte = l.file .. ".part"
            local f = io.open(parte, "wb")
            if f then
                socketutil:set_timeout(socketutil.FILE_BLOCK_TIMEOUT, socketutil.FILE_TOTAL_TIMEOUT)
                local ok, codice = pcall(function()
                    return socket.skip(1, http.request{ url = l.url, headers = { ["Accept-Encoding"] = "identity" }, sink = ltn12.sink.file(f) })
                end)
                socketutil:reset_timeout()
                local peso = lfs.attributes(parte, "size")
                if ok and codice == 200 and peso and (l.peso == 0 or peso == l.peso) then
                    os.rename(parte, l.file)
                else
                    os.remove(parte)
                end
            end
        end
    end)
    if not pid then return 0 end
    scaricamento = { pid = pid, lavori = lavori }
    UIManager:preventStandby()
    local controlla
    controlla = function()
        if not ffiutil.isSubProcessDone(scaricamento.pid) then
            UIManager:scheduleIn(2, controlla)
            return
        end
        local fatto = scaricamento
        scaricamento = nil
        UIManager:allowStandby()
        local mem = laMemoria()
        local scaricati = mem:readSetting("scaricati") or {}
        local arrivati = {}
        for _, l in ipairs(fatto.lavori) do
            if lfs.attributes(l.file, "mode") == "file" then
                scaricati[l.id] = os.time()
                if l.peso == 0 or lfs.attributes(l.file, "size") == l.peso then
                    pcall(conferma, mem, cred, { libro = l.id })
                end
                arrivati[#arrivati + 1] = l.titolo
            end
        end
        mem:saveSetting("scaricati", scaricati)
        self:pianifica(self.manda_parole, 2)
        mem:flush()
        if #arrivati == 0 then return end
        UIManager:show(Notification:new{
            text = #arrivati == 1 and (_("Sul Kindle: ") .. arrivati[1]) or (#arrivati .. _(" libri arrivati sul Kindle")),
        })
        local FileManager = require("apps/filemanager/filemanager")
        local ReaderUI = require("apps/reader/readerui")
        if FileManager.instance then pcall(FileManager.instance.onRefresh, FileManager.instance) end
        -- le collezioni dei nuovi, col plugin che c'e' adesso (quello che ha
        -- cominciato puo' essersi chiuso col suo libro)
        local ui = ReaderUI.instance or FileManager.instance
        local vivo = ui and ui.bookcompanion
        if vivo then pcall(vivo.giroDelloScaffale, vivo, true) end
    end
    UIManager:scheduleIn(2, controlla)
    return #lavori
end

-- I DIZIONARI DEL 40K

-- dove KOReader cerca i dizionari (`ReaderDictionary`)
local function cartellaDeiDizionari()
    local d = G_defaults and G_defaults:readSetting("STARDICT_DATA_DIR")
    return d or os.getenv("STARDICT_DATA_DIR") or (DataStorage:getDataDir() .. "/data/dict")
end

-- i file di una cartella: nome -> peso, e i nomi
local function pesiIn(dir)
    local pesi, nomi = {}, {}
    local ok, iter, obj = pcall(lfs.dir, dir)
    if ok then
        for nome in iter, obj do
            local a = lfs.attributes(dir .. "/" .. nome)
            if a and a.mode == "file" then
                pesi[nome] = a.size
                nomi[#nomi + 1] = nome
            end
        end
    end
    return pesi, nomi
end

-- KOReader legge l'elenco dei dizionari una volta sola (`available_ifos`) e lo
-- rilegge quando ne scarica uno lui: si fa lo stesso, e un dizionario nuovo
-- c'e' dal prossimo libro aperto. Uno che cambia non serve: `sdcv` legge i
-- file a ogni ricerca
local function rileggiIDizionari()
    local ok, RD = pcall(require, "apps/reader/modules/readerdictionary")
    if not (ok and RD and type(RD.init) == "function") then return false end
    for i = 1, 100 do
        local nome = debug.getupvalue(RD.init, i)
        if not nome then break end
        if nome == "available_ifos" then
            debug.setupvalue(RD.init, i, false)
            return true
        end
    end
    return false
end

-- un file piccolo dal NAS (il manifesto)
local function prendi(url)
    local http = require("socket.http")
    local ltn12 = require("ltn12")
    local socketutil = require("socketutil")
    local corpo = {}
    socketutil:set_timeout(socketutil.LARGE_BLOCK_TIMEOUT, socketutil.LARGE_TOTAL_TIMEOUT)
    local ok, codice = pcall(function()
        local _, c = http.request{ url = url, method = "GET", sink = ltn12.sink.table(corpo) }
        return c
    end)
    socketutil:reset_timeout()
    return ok and codice or nil, table.concat(corpo)
end

-- IL GIRO: il manifesto di ogni dizionario, e chi e' cambiato si scarica in
-- un processo a parte. Ogni file arriva come «.part»; solo quando sono
-- arrivati tutti col peso giusto prendono il loro nome, il cartellino per
-- ultimo, e se ne vanno i file del dizionario che il manifesto non ha piu'.
function BookCompanion:giroDeiDizionari()
    local esito = { manifesti = 0, scarico = 0 }
    if not self:attivo("dizionari") or scaricamentoDizionari then return esito end
    local cred = self:credenziali()
    if not cred or not NetworkMgr:isConnected() then return esito end
    esito.cercati = true
    local radice = cartellaDeiDizionari()
    local fatte = self.memoria:readSetting("dizionari_presi") or {}
    local lavori = {}
    for _, cartella in ipairs(Dizionari.CARTELLE) do
        local url = cred.server .. "/bookcompanion/dizionari/" .. cartella .. "/"
        local codice, corpo = prendi(url .. Dizionari.MANIFESTO)
        local m = Dizionari.leggi(cartella, corpo)
        if m then
            esito.manifesti = esito.manifesti + 1
            local dir = radice .. "/" .. cartella
            local pesi = pesiIn(dir)
            if Dizionari.daScaricare(m, fatte[cartella], pesi) then
                lavori[#lavori + 1] = { cartella = cartella, dir = dir, m = m, url = url, nuovo = pesi[cartella .. ".ifo"] == nil }
            end
        elseif codice and codice ~= 404 then
            logger.warn("Book Companion: il dizionario non arriva", cartella, codice)
        end
    end
    if #lavori == 0 then return esito end
    local pid = ffiutil.runInSubProcess(function()
        local http = require("socket.http")
        local ltn12 = require("ltn12")
        local socket = require("socket")
        local socketutil = require("socketutil")
        lfs.mkdir(radice)
        for _, l in ipairs(lavori) do
            lfs.mkdir(l.dir)
            local tutti = true
            for _, f in ipairs(l.m.file) do
                local parte = l.dir .. "/" .. f.nome .. Dizionari.PARTE
                local h = io.open(parte, "wb")
                local ok, codice = false, nil
                if h then
                    socketutil:set_timeout(socketutil.FILE_BLOCK_TIMEOUT, socketutil.FILE_TOTAL_TIMEOUT)
                    ok, codice = pcall(function()
                        return socket.skip(1, http.request{ url = l.url .. f.nome, headers = { ["Accept-Encoding"] = "identity" }, sink = ltn12.sink.file(h) })
                    end)
                    socketutil:reset_timeout()
                end
                if not (ok and codice == 200 and lfs.attributes(parte, "size") == f.peso) then
                    tutti = false
                    break
                end
            end
            if tutti then
                for _, f in ipairs(Dizionari.inOrdine(l.m)) do
                    os.rename(l.dir .. "/" .. f.nome .. Dizionari.PARTE, l.dir .. "/" .. f.nome)
                end
            end
            -- a meta' se ne vanno solo i pezzi: il dizionario di prima resta intero
            local _, nomi = pesiIn(l.dir)
            for _, nome in ipairs(Dizionari.daTogliere(l.cartella, l.m, nomi)) do
                if tutti or nome:sub(-#Dizionari.PARTE) == Dizionari.PARTE then os.remove(l.dir .. "/" .. nome) end
            end
        end
    end)
    if not pid then return esito end
    esito.scarico = #lavori
    scaricamentoDizionari = { pid = pid, lavori = lavori }
    UIManager:preventStandby()
    local controlla
    controlla = function()
        if not ffiutil.isSubProcessDone(scaricamentoDizionari.pid) then
            UIManager:scheduleIn(2, controlla)
            return
        end
        local fatto = scaricamentoDizionari
        scaricamentoDizionari = nil
        UIManager:allowStandby()
        local mem = laMemoria()
        local prese = mem:readSetting("dizionari_presi") or {}
        local arrivati, nuovi = 0, false
        for _, l in ipairs(fatto.lavori) do
            if Dizionari.arrivato(l.m, (pesiIn(l.dir))) then
                prese[l.cartella] = l.m.versione
                arrivati = arrivati + 1
                nuovi = nuovi or l.nuovo
            end
        end
        mem:saveSetting("dizionari_presi", prese)
        mem:flush()
        if arrivati == 0 then return end
        local riletti = nuovi and rileggiIDizionari()
        UIManager:show(Notification:new{
            text = (nuovi and not riletti) and _("Dizionari del 40K arrivati: riavvia KOReader per vederli")
                or _("Dizionari del 40K aggiornati"),
        })
    end
    UIManager:scheduleIn(2, controlla)
    return esito
end

-- IL VOLUME FINITO QUI: il suo seguito si scarica al prossimo giro, anche se
-- l'app non ha ancora saputo niente
function BookCompanion:segnaFinito(sicuro)
    local ds = self.ui and self.ui.doc_settings
    local doc = self.ui and self.ui.document
    if not (ds and doc) then return end
    if not sicuro then
        local summary = ds:readSetting("summary")
        local p = ds:readSetting("percent_finished")
        local ok, pagine = pcall(doc.getPageCount, doc)
        if ok and pagine and pagine > 0 and self.ui.getCurrentPage then
            local ok2, ora = pcall(self.ui.getCurrentPage, self.ui)
            if ok2 and ora then p = math.max(tonumber(p) or 0, ora / pagine) end
        end
        if not Scaffale.finito(p, summary and summary.status) then return end
    end
    local s = Scaffale.leggi(util.readFromFile(FILE_SCAFFALE, "rb"))
    if not s then return end
    local v = Scaffale.riconosci({ md5 = self:documento(), peso = doc.file and lfs.attributes(doc.file, "size") }, Scaffale.indice(s))
    if not v then return end
    local finiti = self.memoria:readSetting("finiti") or {}
    if finiti[v.id] then return end
    finiti[v.id] = os.time()
    self.memoria:saveSetting("finiti", finiti)
    self.memoria:flush()
end

-- a che punto e' lo scaricamento: quanti libri sono arrivati e quale scende
function BookCompanion:aCheePunto()
    local arrivati, adesso = 0, nil
    for _, l in ipairs(scaricamento and scaricamento.lavori or {}) do
        if lfs.attributes(l.file, "mode") == "file" then
            arrivati = arrivati + 1
        elseif not adesso and lfs.attributes(l.file .. ".part", "mode") == "file" then
            adesso = l
        end
    end
    local totale = #(scaricamento and scaricamento.lavori or {})
    local riga = T(_("Sto gia' scaricando: %1 di %2 libri arrivati."), arrivati, totale)
    if adesso then
        local mb = math.floor((lfs.attributes(adesso.file .. ".part", "size") or 0) / 1048576)
        local di = adesso.peso > 0 and T(_(" di %1"), math.floor(adesso.peso / 1048576)) or ""
        riga = riga .. "\n" .. T(_("Adesso: %1 (%2%3 MB)."), adesso.titolo, mb, di)
    end
    return riga
end

function BookCompanion:scaricaAMano()
    NetworkMgr:runWhenConnected(function()
        local esito = self:giroDelloScaffale()
        local diz = self:giroDeiDizionari()
        local righe = {}
        if not esito.scaffale then
            righe[1] = self:credenziali() and _("Lo scaffale non arriva dal NAS: apri l'app col NAS acceso, poi riprova.") or _("Manca il server: imposta prima la sincronizzazione della posizione (Strumenti → Sincronizzare la posizione di lettura).")
        else
            if esito.scarico > 0 then righe[#righe + 1] = esito.scarico == 1 and _("Un libro in arrivo.") or (esito.scarico .. _(" libri in arrivo.")) end
            if scaricamento and esito.scarico == 0 then righe[#righe + 1] = self:aCheePunto() end
            if esito.copertine > 0 then righe[#righe + 1] = esito.copertine == 1 and _("La copertina dell'app di un libro in arrivo.") or T(_("Le copertine dell'app di %1 libri in arrivo."), esito.copertine) end
            if #righe == 0 and diz.scarico == 0 and not (diz.cercati and diz.manifesti == 0) then righe[1] = _("Niente da scaricare: hai gia' tutto.") end
        end
        if diz.scarico > 0 then righe[#righe + 1] = _("I dizionari del 40K in arrivo.") end
        -- nessun manifesto lassu': non e' «hai gia' tutto», l'app non li ha scritti
        if diz.cercati and diz.manifesti == 0 then
            righe[#righe + 1] = _("I dizionari del 40K non sono ancora sul NAS: li scrive l'app, a ogni giro col NAS, quando nel dispositivo i wiki del 40K sono scaricati.")
        end
        UIManager:show(InfoMessage:new{ text = table.concat(righe, "\n") })
    end)
end

function BookCompanion:pianifica(cosa, secondi)
    UIManager:unschedule(cosa)
    UIManager:scheduleIn(secondi, cosa)
end

local function fileBC(doc)
    return DataStorage:getSettingsDir().."/bc-offline-"..doc..".json"
end

local function ultimoBC(file)
    local ultimo
    for _,ext in ipairs({"",".ia",".opus",".schede"}) do
        local ora=lfs.attributes(file..ext,"modification")
        if ora and (not ultimo or ora>ultimo) then ultimo=ora end
    end
    return ultimo
end

function BookCompanion:pacchettoBC()
    local doc=self:documento()
    if not Offline.valido(doc) then return end
    local a=Offline.leggi(util.readFromFile(fileBC(doc),"rb"),doc)
    if not a then return end
    local s=Scaffale.leggi(util.readFromFile(FILE_SCAFFALE,"rb"))
    if s then return Offline.filtra(a,Scaffale.indice(s)) end
end

function BookCompanion:scaricaOfflineBC(manuale,dopo)
    local doc=self:documento()
    local cred=self:credenziali()
    local function esito(t)
        if manuale then UIManager:show(InfoMessage:new{text=t}) end
    end
    if not Offline.valido(doc) or not cred or not NetworkMgr:isConnected() then
        return esito("Apri il libro con il Wi-Fi attivo e la sincronizzazione configurata.")
    end
    if self.offlineInCorso then return esito("Download in corso.") end
    local file=fileBC(doc)
    local prima=ultimoBC(file)
    local pid=ffiutil.runInSubProcess(function()
        for prefisso,ext in pairs({schede=".schede",oracolo=".dirette",indice=".indice",profili=".profili"}) do
        local stato,schede=prendi(cred.server.."/libri/book-companion/_Kindle/"..prefisso.."-"..doc..".json")
        if stato==200 and Offline.schede(schede,doc) then
            local out=io.open(file..ext..".part","wb")
            if out then
                local scritto=out:write(schede)
                if out:close() and scritto then os.rename(file..ext..".part",file..ext) end
            end
        end
        end
        for _,tipo in ipairs({"opus","ia"}) do
        local status, raw=prendi(cred.server.."/libri/book-companion/_Kindle/"..tipo.."/"..doc..".json")
        if status==200 and Offline.ia(raw,doc) then
            local dest=file.."."..tipo
            local out=io.open(dest..".part","wb")
            if out then
                local scritto=out:write(raw)
                if out:close() and scritto then os.rename(dest..".part",dest) end
            end
        end
        end
        local codice, corpo=prendi(cred.server.."/bookcompanion/offline/"..doc..".json")
        if codice~=200 or not Offline.leggi(corpo,doc) then return end
        local f=io.open(file..".part","wb")
        if not f then return end
        local ok=f:write(corpo)
        if f:close() and ok then os.rename(file..".part",file) end
    end)
    if not pid then return esito("Impossibile avviare il download.") end
    self.offlineInCorso=true
    local function pronto()
        if not ffiutil.isSubProcessDone(pid) then return UIManager:scheduleIn(2,pronto) end
        self.offlineInCorso=nil
        if not manuale or self:documento()~=doc then return end
        if dopo then return dopo() end
        local ora=ultimoBC(file)
        if ora and ora~=prima then
            esito(os.date("Contenuti scaricati · %d/%m %H:%M",ora))
        else
            esito("Nessun nuovo download. Controlla rete e catalogo NAS.")
        end
    end
    UIManager:scheduleIn(2,pronto)
end

function BookCompanion:onResume()
    if self.ui.document then self:pianifica(self.offlineBC,25) end
end

function BookCompanion:onReaderReady()
    self:pianifica(self.offlineBC,25)
    self:collegaAssistente()
    self:collegaDizionarioBC()
    local sync = self.ui.kosync
    local documento = self:documento()
    local cred = self:credenziali()
    pcall(conferma, self.memoria, cred, { documento = documento })
    if documento and sync and sync.syncToProgress and not sync.bc_conferma then
        local originale = sync.syncToProgress
        sync.bc_conferma = true
        sync.syncToProgress = function(istanza, progresso, ...)
            local esito = originale(istanza, progresso, ...)
            if progresso and esito ~= false then
                pcall(conferma, self.memoria, self:credenziali(), { documento = documento, progresso = tostring(progresso) })
                self:pianifica(self.manda_parole, 2)
            end
            return esito
        end
    end
    self:ricordaTitolo()
    self:preparaNote()
    self:pianifica(self.manda_parole, 3)
end

function BookCompanion:onAnnotationsModified()
    self:pianifica(self.manda_note, ATTESA_NOTE)
end

function BookCompanion:onWordLookedUp()
    self:pianifica(self.manda_parole, ATTESA_PAROLE)
end

function BookCompanion:onCloseDocument()
    UIManager:unschedule(self.offlineBC)
    if self.lookupBC and self.ui.dictionary then self.ui.dictionary.onLookupWord=self.lookupBC self.lookupBC=nil end
    if self.originaleDictBC and self.ui.dictionary then self.ui.dictionary.showDict=self.originaleDictBC self.originaleDictBC=nil end
    UIManager:unschedule(self.manda_note)
    self:preparaNote()
    self:mandaTutto()
    self:segnaFinito()
end

function BookCompanion:onEndOfBook()
    self:segnaFinito(true)
    self:pianifica(self.giro_scaffale, ATTESA_SCAFFALE)
end

function BookCompanion:onNetworkConnected()
    if self.ui.document then self:pianifica(self.offlineBC,25) end
    self:pianifica(self.manda_parole, 2)
    self:pianifica(self.giro_scaffale, ATTESA_SCAFFALE)
    self:pianifica(self.giro_dizionari, ATTESA_SCAFFALE * 2)
end

function BookCompanion:onCloseWidget()
    UIManager:unschedule(self.offlineBC)
    UIManager:unschedule(self.manda_note)
    UIManager:unschedule(self.manda_parole)
    UIManager:unschedule(self.giro_scaffale)
    UIManager:unschedule(self.giro_dizionari)
end

function BookCompanion:mandaAMano()
    self:preparaNote()
    NetworkMgr:runWhenConnected(function()
        local esito = self:mandaTutto()
        local righe = {}
        if esito.libri > 0 then righe[#righe + 1] = esito.libri == 1 and _("Evidenziazioni di un libro mandate.") or (esito.libri .. _(" libri con le evidenziazioni mandati.")) end
        if esito.parole then righe[#righe + 1] = esito.parole .. _(" parole mandate.") end
        if esito.tempo then righe[#righe + 1] = _("Tempo di lettura mandato.") end
        if esito.errore then righe[#righe + 1] = esito.errore end
        if #righe == 0 then righe[1] = _("Niente di nuovo: l'app ha gia' tutto.") end
        UIManager:show(InfoMessage:new{ text = table.concat(righe, "\n") })
    end)
end

local function avviso(testo)
    UIManager:show(InfoMessage:new{ text = testo })
end

local function paginaTesto(titolo, testo)
    UIManager:show(require("ui/widget/textviewer"):new{ title = titolo, text = testo })
end

local function menuBC(titolo, voci, perpage)
    if #voci == 0 then return avviso("Nessuna voce. Apri Book Companion sul PC per aggiornare il catalogo.") end
    local menu
    menu = require("ui/widget/menu"):new{
        title = titolo, item_table = voci, perpage = perpage, is_popout = true,
        width = math.floor(Device.screen:getWidth() * 0.96),
        height = math.floor(Device.screen:getHeight() * 0.88),
        close_callback = function() UIManager:close(menu) end,
    }
    UIManager:show(menu)
end

local function azione(testo, f)
    return { text = testo, callback = function()
        UIManager:nextTick(function()
            local ok, err = pcall(f)
            if not ok then
                logger.warn("Book Companion: operazione non disponibile", type(err))
                avviso("Operazione non disponibile in questa versione di KOReader.")
            end
        end)
    end }
end

function BookCompanion:prendiVolume(v)
    if not Aiuto.scaricabile(v) then return avviso("Copia per Kindle non disponibile.") end
    NetworkMgr:runWhenConnected(function()
        local cred = self:credenziali()
        if not cred then return avviso("Configura prima il server di sincronizzazione.") end
        if scaricamento then return avviso("Download in corso. Riprova alla fine.") end
        local n = self:scarica({v}, cred)
        avviso(n > 0 and ("Download avviato: "..v.titolo) or "File già presente o download non avviato.")
    end)
end

function BookCompanion:schedaVolume(s, v)
    local righe = {}
    local function gruppo(campo, etichetta)
        local nome = Aiuto.gruppo(v,campo)
        if nome ~= "" then
            righe[#righe+1] = azione(etichetta..nome, function() self:volumi(s,campo,nome) end)
        end
    end
    local id = type(s.seguito) == "table" and s.seguito[v.id]
    local prossimo = id and Scaffale.indice(s).perId[id]
    if prossimo then
        righe[#righe+1] = azione("Scarica il seguito · "..prossimo.titolo, function() self:prendiVolume(prossimo) end)
    end
    gruppo("saga","Ordine della saga · ")
    gruppo("serie","Ordine della serie · ")
    gruppo("autore","Altri libri · ")
    righe[#righe+1] = azione("Scarica questo volume", function() self:prendiVolume(v) end)
    menuBC(v.titolo, righe)
end

function BookCompanion:volumi(s,campo,valore)
    local righe = {}
    for _,v in ipairs(Aiuto.elenco(s,campo,valore)) do
        local n = tonumber(v.ordine or v.posto)
        local prefisso = n and (campo == "saga" or campo == "serie") and (n..". ") or ""
        righe[#righe+1] = azione(prefisso..v.titolo, function() self:schedaVolume(s,v) end)
    end
    menuBC((campo == "saga" or campo == "serie" or campo == "autore") and valore or "Biblioteca",righe)
end

function BookCompanion:catalogoBC(aperto)
    local s = self:prendiLoScaffale(self:credenziali())
    if not s then return avviso("Catalogo assente. Collega il Wi-Fi e aggiorna la biblioteca.") end
    if aperto then
        local file = self.ui.document.file
        local v = Scaffale.riconosci({md5=self:documento(),peso=file and lfs.attributes(file,"size")},Scaffale.indice(s))
        if v then return self:schedaVolume(s,v) end
        return avviso("Volume non riconosciuto. Cercalo nella biblioteca per saga o autore.")
    end
    local function categoria(titolo,campo)
        return azione(titolo,function()
            local voci, viste = {}, {}
            for _,v in ipairs(s.libri) do
                local nome = Aiuto.gruppo(v,campo)
                if nome ~= "" and not viste[nome] then
                    viste[nome] = true
                    voci[#voci+1] = azione(nome,function() self:volumi(s,campo,nome) end)
                end
            end
            table.sort(voci,function(a,b) return a.text:lower() < b.text:lower() end)
            menuBC(titolo,voci)
        end)
    end
    menuBC("Biblioteca · "..#s.libri,{
        azione("In lettura",function() self:volumi(s,"stato","reading") end),
        azione("Preferiti",function() self:volumi(s,"preferito",true) end),
        categoria("Saghe","saga"), categoria("Serie","serie"), categoria("Autori","autore"),
        azione("Tutti i titoli",function() self:volumi(s) end),
    })
end

function BookCompanion:indiceLetto(aggiornato)
    local doc=self:documento()
    if not Offline.valido(doc) then return avviso("Edizione non riconosciuta.") end
    local a=Offline.schede(util.readFromFile(fileBC(doc)..".indice","rb"),doc)
    local s=Scaffale.leggi(util.readFromFile(FILE_SCAFFALE,"rb"))
    local nomi=Offline.consultabili(a,s and Scaffale.indice(s),self.ui,nil,"indice")
    local voci={}
    for _,c in pairs(nomi) do
        local nome=c.nome
        voci[#voci+1]=azione(nome,function()
            if self:documento()==doc then self:profiloBC(nome,nil) end
        end)
    end
    if #voci==0 and not aggiornato then return self:richiediIA("indice") end
    if #voci==0 then return avviso("Nessuna voce verificata fino a qui.") end
    table.sort(voci,function(a,b) return a.text<b.text end)
    table.insert(voci,1,azione("Aggiorna fino a qui · gratis",function() self:richiediIA("indice") end))
    menuBC("Voci già incontrate",voci)
end

function BookCompanion:collegaDizionarioBC()
    local d=self.ui.dictionary
    if not d or not d.showDict or self.originaleDictBC then return end
    local lookup=d.onLookupWord
    if lookup then
        self.lookupBC=lookup
        d.onLookupWord=function(dict,word,sane,boxes,highlight,...)
            if sane==false and highlight and type(word)=="string" then
                local nome=util.cleanupSelectedText(word):gsub("^%p+",""):gsub("%p+$","")
                if nome:match("^%S+$") then
                    local pos=highlight.selected_text and highlight.selected_text.pos0
                    local ok,shown=pcall(self.profiloBC,self,nome,pos,nil,true,true)
                    if ok and shown then
                        if highlight.onClose then highlight:onClose() end
                        return true
                    end
                end
            end
            return lookup(dict,word,sane,boxes,highlight,...)
        end
    end
    local originale=d.showDict
    self.originaleDictBC=originale
    d.showDict=function(dict,word,results,boxes,link,close,...)
        local bloccate=0
        for _,r in ipairs(results or {}) do
            if (r.dict=="Fandom 40K (Book Companion)" or r.dict=="Lexicanum (Book Companion)") and
                type(r.definition)=="string" and r.definition:find("Voce nascosta",1,true) then
                bloccate=bloccate+1
                r.definition="Apri Book Companion e scegli Sinossi e riassunto per una spiegazione senza anticipazioni."
            end
        end
        if bloccate>0 and bloccate==#results and type(word)=="string" and Offline.valido(self:documento()) then
            if type(close)=="function" then close() end
            return self:profiloBC(word,nil)
        end
        return originale(dict,word,results,boxes,link,close,...)
    end
end

function BookCompanion:domandeBC(nome,selezione)
    local doc=self:documento()
    local function chiedi(q)
        if self:documento()~=doc then return end
        q=q:gsub("%s+"," "):gsub("^ ",""):gsub(" $","")
        if q=="" or #q>350 then return avviso("Scrivi una domanda breve.") end
        self:profiloBC(nome,selezione,q)
    end
    local voci={}
    for _,pair in ipairs({
        {"Poteri e capacità","Quali poteri e capacità ha mostrato?"},
        {"Relazioni","Quali rapporti ha con gli altri personaggi?"},
        {"Fazione e ruolo","A quale gruppo appartiene e quale ruolo ricopre?"},
        {"Ultimi eventi","Che cosa ha fatto di recente?"}
    }) do
        local q=pair[2]
        voci[#voci+1]=azione(pair[1],function() chiedi(q) end)
    end
    voci[#voci+1]=azione("Scrivi una domanda…",function()
        local box
        box=require("ui/widget/inputdialog"):new{
            title=nome.." · domanda gratuita",input="",input_hint="Chiedi qualcosa sul personaggio",
            buttons={{ {text="Annulla",callback=function() UIManager:close(box) end},
                {text="Chiedi",is_enter_default=true,callback=function()
                    local q=box:getInputText()
                    UIManager:close(box)
                    chiedi(q)
                end} }},
        }
        UIManager:show(box)
        box:onShowKeyboard()
    end)
    voci[#voci+1]=azione("Altre fonti e opzione Claude",function() self:fontiBC("chi",nome,selezione) end)
    menuBC(nome.." · approfondisci gratis",voci)
end

function BookCompanion:profiloBC(nome,selezione,domanda,finito,soloLocale)
    local doc=self:documento()
    if soloLocale and not Offline.valido(doc) then return false end
    if not Offline.valido(doc) then return avviso("Edizione non riconosciuta.") end
    local s=Scaffale.leggi(util.readFromFile(FILE_SCAFFALE,"rb"))
    local ind=s and Scaffale.indice(s)
    local function cerca(ext,tipo)
        local a=Offline.schede(util.readFromFile(fileBC(doc)..ext,"rb"),doc)
        return Offline.consultabili(a,ind,self.ui,selezione,tipo,domanda)[Offline.nome(nome)]
    end
    local c=cerca(".profili",domanda and "domanda" or "profilo")
    local fresh=c and c.revisione==2
    if soloLocale and not fresh then return false end
    -- In rete sostituisci le vecchie sintesi prima di visualizzarle.
    -- Fuori rete conserva l'accesso alle schede già verificate.
    if not fresh and not finito and NetworkMgr:isConnected() then
        return self:richiediIA("profilo",nome,selezione,domanda)
    end
    if not c and not domanda then c=cerca(".dirette","sinossi") end
    if not c then
        if finito then return avviso("Nessuna risposta verificabile a questa posizione.") end
        return self:richiediIA("profilo",nome,selezione,domanda)
    end
    local function mostra()
        local viewer
        local function apri()
            UIManager:close(viewer)
            if self:documento()==doc then self:domandeBC(nome,selezione) end
        end
        local text=c.testo
        if c.alias and #c.alias>1 then text=table.concat(c.alias," · ").."\n\n"..text end
        if type(c.wiki)=="table" and #c.wiki>0 then
            local fonti={}
            for _,w in ipairs(c.wiki) do
                if w=="lexicanum" then fonti[#fonti+1]="Lexicanum" end
                if w=="fandom" then fonti[#fonti+1]="Fandom" end
                if w=="tolkiengateway" then fonti[#fonti+1]="Tolkien Gateway" end
                if w=="coppermind" then fonti[#fonti+1]="The Coppermind" end
                if w=="awoiaf" then fonti[#fonti+1]="A Wiki of Ice and Fire" end
            end
            if #fonti>0 then text=text.."\n\nIndici consultati · "..table.concat(fonti," · ") end
        end
        if domanda then text=domanda.."\n\n"..text end
        viewer=require("ui/widget/textviewer"):new{
            title=c.nome,text=text,add_default_buttons=true,
            buttons_table={{{text="Approfondisci · gratis",callback=apri}}},
        }
        UIManager:show(viewer)
    end
    mostra()
    if soloLocale then return true end
    if finito or self.inAttesaIA then return end
    local first,par=Offline.limite(self.ui,c.tipo)
    local changed=first and (first>c.prima or first==c.prima and (par or 0)>1
        or first==c.prima-1 and par and c.ultimoParagrafo and par>c.ultimoParagrafo+1)
    if (changed or not fresh) and NetworkMgr:isConnected() and self:credenziali() then
        self:richiediIA("profilo",nome,selezione,domanda,true)
    end
end

function BookCompanion:richiediIA(tipo,nome,selezione,domanda,silenzioso)
    local doc=self:documento()
    if not Offline.valido(doc) then return avviso("Edizione non riconosciuta.") end
    if self.inAttesaIA then return avviso("Richiesta già in corso.") end
    local cred=self:credenziali()
    if not cred or not NetworkMgr:isConnected() then
        return avviso("Nessuna risposta salvata qui. Per crearla attiva Wi-Fi e sincronizzazione.")
    end
    local d=self.ui.document
    local formato=tostring(d.file):lower():match("%.([a-z]+)$")
    if formato~="epub" and formato~="pdf" then return avviso("Serve un EPUB o PDF.") end
    local prima,par=Offline.limite(self.ui,formato)
    if not prima then return avviso("Posizione non verificabile.") end
    if formato=="epub" and type(selezione)=="string" and d.getPageFromXPointer then
        local ok,page=pcall(d.getPageFromXPointer,d,selezione)
        local f,p=selezione:match("^/body/DocFragment%[(%d+)%]/body/p%[(%d+)%]")
        if ok and page==d:getCurrentPage() and tonumber(f)==prima then par=tonumber(p) or par end
    end
    local json=require("rapidjson")
    local token=require("ffi/sha2").sha256(doc..tipo..os.time()..tostring({}))
    local corpo=json.encode{token=token,documento=doc,azione=tipo,domanda=domanda,confermaOpus=tipo=="chi" or tipo=="spiega" or tipo=="tris",nome=nome,prima=prima,
        paragrafo=par and par>1 and par or nil}
    local tmp=fileBC(doc)..token
    local pid=ffiutil.runInSubProcess(function()
        local code=manda(cred.server.."/bookcompanion/oracolo/"..token..".json",corpo,cred)
        local msg="Invio non riuscito. Controlla rete e credenziali KOReader."
        if code==201 or code==204 then
            msg="Risposta in attesa. Controlla che il PC sia acceso e riprova fra poco."
            for i=1,(tipo=="profilo" and 75 or 40) do
                require("socket").sleep(3)
                local status,raw=prendi(cred.server.."/libri/book-companion/_Kindle/oracolo-esiti/"..token..".json")
                if status==200 then
                    local ok,r=pcall(json.decode,raw)
                    if ok and type(r)=="table" and r.token==token then msg=r.messaggio break end
                end
            end
        end
        local out=io.open(tmp,"wb")
        if out then out:write(msg) out:close() end
    end)
    if not pid then return avviso("Invio non avviato.") end
    self.inAttesaIA=true
    if not silenzioso then UIManager:show(Notification:new{text="Verifico le fonti già lette. Puoi continuare a leggere."}) end
    local function pronto()
        if not ffiutil.isSubProcessDone(pid) then return UIManager:scheduleIn(2,pronto) end
        local msg=util.readFromFile(tmp,"rb")
        os.remove(tmp)
        self.inAttesaIA=nil
        if self:documento()~=doc then return end
        if msg~="OK" then
            if silenzioso then return end
            if tipo=="profilo" and not domanda then
                UIManager:show(Notification:new{text=msg or "Risposta non ricevuta."})
                return self:fontiBC("chi",nome,selezione)
            end
            return avviso(msg or "Risposta non ricevuta.")
        end
        local function aggiorna()
            if self:documento()~=doc then return end
            if self.offlineInCorso then return UIManager:scheduleIn(2,aggiorna) end
            self:scaricaOfflineBC(true,function()
                if silenzioso then return end
                if tipo=="profilo" then return self:profiloBC(nome,selezione,domanda,true) end
                if tipo=="indice" then return self:indiceLetto(true) end
                if tipo=="tris" then return self:leggiBC("opus") end
                self:oracoloBC(nome,selezione,tipo,true)
            end)
        end
        aggiorna()
    end
    UIManager:scheduleIn(2,pronto)
end

-- Controlla solo le intestazioni StarDict. Nessuna trama nel menu.
local function voce40K(termine)
    local parola=Offline.nome(termine)
    if #parola>120 or parola=="" then return false end
    for _,cartella in ipairs(Dizionari.CARTELLE) do
        local base=cartellaDeiDizionari().."/"..cartella.."/"..cartella
        for _,ext in ipairs({".idx",".syn"}) do
            local raw=util.readFromFile(base..ext,"rb")
            if raw then
                local i=1
                while i<=#raw do
                    local z=raw:find("\0",i,true)
                    if not z then break end
                    if Offline.nome(raw:sub(i,z-1))==parola then return true end
                    i=z+1+(ext==".idx" and 8 or 4)
                end
            end
        end
    end
    return false
end

function BookCompanion:fontiBC(tipo,termine,selezione)
    local ok,trovata=pcall(voce40K,termine)
    local doc=self:documento()
    local pagina,par=Offline.limite(self.ui,self.ui.rolling and "epub" or "pdf")
    local voci={
        azione("Sinossi e riassunto · gratis",function() if tipo=="chi" then return self:profiloBC(termine,selezione) end self:oracoloBC(termine,selezione,"sinossi") end),
        azione("Dizionari locali · gratis",function() self.ui.dictionary:onLookupWord(termine,true) end),
        azione("Cerca schede sul NAS · gratis",function()
            self:scaricaOfflineBC(true,function() self:oracoloBC(termine,selezione,tipo,true) end)
        end),
        azione((tipo=="chi" and "Chi è?" or "Spiega").." · usa Claude a pagamento",function()
            local p,n=Offline.limite(self.ui,self.ui.rolling and "epub" or "pdf")
            if self:documento()~=doc or p~=pagina or n~=par then return avviso("Seleziona di nuovo il testo.") end
            self:richiediIA(tipo,termine,selezione)
        end),
    }
    table.insert(voci,ok and trovata and 1 or 3,azione(
        (ok and trovata and "Voce 40K trovata" or "Cerca in Fandom e Lexicanum").." · possibili spoiler",
        function() self.ui.dictionary:stardictLookup(termine,{"Lexicanum (Book Companion)","Fandom 40K (Book Companion)"},false) end))
    menuBC("Prima le fonti gratuite",voci)
end

function BookCompanion:oracoloBC(termine,selezione,tipo,finito)
    local doc=self:documento()
    if not Offline.valido(doc) then return avviso("Edizione non riconosciuta.") end
    local a=Offline.schede(util.readFromFile(fileBC(doc)..".schede","rb"),doc)
    local s=Scaffale.leggi(util.readFromFile(FILE_SCAFFALE,"rb"))
    local ind=s and Scaffale.indice(s)
    local elenco=Offline.consultabili(a,ind,self.ui,selezione,tipo)
    local b=Offline.schede(util.readFromFile(fileBC(doc)..".dirette","rb"),doc)
    for n,c in pairs(Offline.consultabili(b,ind,self.ui,selezione,tipo)) do elenco[n]=elenco[n] or c end
    if tipo=="chi" or not tipo then
        local altro="sinossi"
        for _,archivio in pairs({a,b}) do
            for n,c in pairs(Offline.consultabili(archivio,ind,self.ui,selezione,altro)) do elenco[n]=elenco[n] or c end
        end
    end
    if termine then
        local c=elenco[Offline.nome(termine)]
        if c and c.azione=="sinossi" then return paginaTesto(c.nome,c.testo) end
        if c then return paginaTesto(tipo=="spiega" and "Spiegazione" or "Chi è "..c.nome.." · Oracolo",c.testo) end
        if tipo=="sinossi" and not finito then return self:richiediIA(tipo,termine,selezione) end
        if tipo and not finito then return self:fontiBC(tipo,termine,selezione) end

    else
        local voci={}
        for _,c in pairs(elenco) do
            local nome=c.nome
            voci[#voci+1]=azione(nome,function()
                if self:documento()==doc then self:oracoloBC(nome) end
            end)
        end
        table.sort(voci,function(x,y) return x.text<y.text end)
        if #voci>0 then return menuBC("Oracolo · schede salvate",voci) end
    end
    return avviso("Nessuna scheda consultabile qui. Le risposte che usano passaggi successivi restano nascoste. Controlla il Wi-Fi per ricevere le schede già salvate.")
end

function BookCompanion:datiIA(opus)
    local doc=self:documento()
    if not Offline.valido(doc) then return nil,nil,"Libro non riconosciuto." end
    local a=Offline.ia(util.readFromFile(fileBC(doc)..(opus and ".opus" or ".ia"),"rb"),doc)
    local s=Scaffale.leggi(util.readFromFile(FILE_SCAFFALE,"rb"))
    local ind=s and Scaffale.indice(s)
    local quanti=a and #a.volumi
    if not a or not ind or not Offline.filtra(a,ind) then
        return nil,nil,opus and "Richiedi i tre riassunti nella scheda del libro su Book Companion e aggiorna dal NAS."
            or "Riassunto locale assente. Sincronizza il PC, poi aggiorna dal NAS."
    end
    local limite,par=Offline.limite(self.ui,a.richiesta.tipo)
    if limite==a.richiesta.prima and a.richiesta.paragrafo and (not par or par<a.richiesta.paragrafo) then limite=nil end
    if not limite or limite<a.richiesta.prima then return nil,nil,"Riepilogo nascosto per evitare anticipazioni." end
    if (quanti==0 and not a.tris) or quanti~=#a.volumi then a.sintesiSaga=nil end
    for _,v in ipairs(a.volumi) do
        if not ind.perId[v.id] or ind.perId[v.id].documento~=v.documento then a.sintesiSaga=nil end
    end
    return a,ind
end

local function copertura(a)
    local q=a.richiesta
    if q.paragrafo and q.paragrafo>1 then return "Sez. "..q.prima.." · fino al par. "..(q.paragrafo-1) end
    return (q.tipo=="epub" and "Fino alla sezione " or "Fino a pagina ")..(q.prima-1)..((a.tavole or 0)>0 and " · campione" or "")
end

function BookCompanion:leggiParteBC(parte,metodo)

    if metodo=="auto" or metodo=="opus" then
        local a,_,motivo=self:datiIA(true)
        local testo
        if a and a.tris then
            if parte=="recente" then testo=a.dove else testo=a.sintesiSaga end
        end
        if type(testo)=="string" and testo~="" then
            local titolo=parte=="recente" and "Ripresa" or "Saga"
            return paginaTesto(titolo.." · Opus · "..copertura(a),testo)
        end
        if metodo=="opus" then
            return avviso(motivo or "Sintesi Opus assente o nascosta. Richiedi i tre riassunti nell’app e aggiorna dal NAS.")
        end
    end
    return self:mostraIA(parte)
end

function BookCompanion:mostraIA(saga,opus,automatico)
    local a,ind,motivo=self:datiIA(opus)
    if not a then
        if not automatico then return avviso(motivo) end
        if opus then return self:mostraIA(false,false,true) end
        return avviso(motivo or "Sintesi non disponibile.")
    end
    if opus then return paginaTesto("Libro · Opus · "..copertura(a).." · offline",table.concat(a.punti,"\n\n")) end
    local righe={}
    if saga=="recente" then
        local testo=a.dove~="" and a.dove or table.concat(a.punti,"\n\n"):match("([^\n]+)%s*$")
        return paginaTesto("Ripresa · "..copertura(a),testo or "Sintesi assente.")
    end
    if saga and type(a.sintesiSaga)=="string" and a.sintesiSaga~="" then
        return paginaTesto("Saga · "..copertura(a),a.sintesiSaga)
    end
    if saga then
        for _,v in ipairs(a.volumi) do
            local b=ind.perId[v.id]
            if b and b.documento==v.documento then
                righe[#righe+1]=v.titolo.."\n"..table.concat(v.punti,"\n")
            end
        end
        if not a.pronto then righe[#righe+1]="Volumi precedenti in elaborazione." end
    end
    righe[#righe+1]=copertura(a)
    righe[#righe+1]=table.concat(a.punti,"\n\n")
    if a.narrativa~=2 then righe[#righe+1]=a.dove end
    if a.incompleto then righe[#righe+1]="Alcuni eventi potrebbero mancare." end
    paginaTesto(saga and "La saga finora" or "Eventi principali",table.concat(righe,"\n\n"))
end

local metodiBC = {
    {"auto","Automatico","Prima Opus, poi IA locale"},
    {"opus","Claude Opus","Riassunto richiesto nell’app"},
    {"ia","IA locale","Riassunto preparato dal PC"},
}

function BookCompanion:leggiBC(metodo)

    self:mostraIA(false,metodo~="ia",metodo=="auto")
end

function BookCompanion:assistenteBC()
    if not self.ui.document then return avviso("Apri un libro per usare l’assistente di lettura.") end
    local function menu(t,v) menuBC(t,v,7) end
    local function salva(k,v)
        self.memoria:saveSetting(k,v)
        self.memoria:flush()
    end
    local preferito=self.memoria:readSetting("metodo_assistente") or "auto"
    if preferito=="testo" then preferito="auto" end
    local function metodi(imposta)
        local v={}
        for i,m in ipairs(metodiBC) do
            local id,nome=m[1],m[2]
            if imposta then
                v[#v+1]=azione((preferito==id and "✓ " or "")..nome,function()
                    salva("metodo_assistente",id)
                    preferito=id
                    avviso(nome.." · "..m[3])
                end)
            elseif i>1 then
                v[#v+1]=azione(m[3],function() self:leggiBC(id) end)
            end
        end
        menu(imposta and "Metodo per libro, ripresa e saga" or "Solo per questa volta",v)
    end
    local function stato()
        local righe={}
        local doc=self:documento()
        if not Offline.valido(doc) then return avviso("Libro non riconosciuto.") end
        for i=2,3 do
            local a,_,err=self:datiIA(i==2)
            righe[#righe+1]=metodiBC[i][2].." · "..(a and copertura(a) or err)
        end
        local dati=self:pacchettoBC()
        righe[#righe+1]=dati and "Archivio offline · "..#dati.volumi.." volumi precedenti" or "Archivio assente. Aggiorna dal NAS."
        local ora=ultimoBC(fileBC(doc))
        righe[#righe+1]=ora and os.date("Ultimo download · %d/%m/%Y %H:%M",ora) or "Nessun download"
        paginaTesto("Disponibilità offline",table.concat(righe,"\n\n"))
    end
    local function impostazioni()
        local auto=self:attivo("auto_assistente")
        menu("Impostazioni assistente",{
            azione("Metodo preferito ›",function() metodi(true) end),
            azione(auto and "Disattiva aggiornamento automatico" or "Attiva aggiornamento automatico",function()
                salva("auto_assistente",not auto)
                UIManager:unschedule(self.offlineBC)
                if not auto then self:pianifica(self.offlineBC,1) end
                avviso(auto and "Aggiorna manualmente dal NAS." or "Download automatico con Wi-Fi attivo.")
            end),
            azione("Disponibilità offline e ultimo download",stato),
            azione("Guida · "..Aiuto.versione,function()
                paginaTesto("Assistente di lettura","Automatico usa il primo riassunto sicuro disponibile sul Kindle. Preferisce le sintesi salvate di Opus e poi quelle locali. Sinossi e riassunto usa il PC senza costi API. Chi è cerca schede e alias, poi usa il PC gratuitamente. Riapri la voce per vedere gli aggiornamenti. Approfondisci permette di fare domande sul testo letto. Le sintesi locali e le richieste a pagamento inviano la selezione o la posizione al PC via NAS. Solo su scelta esplicita il PC usa Claude a pagamento, massimo 5 USD al mese sul registro Opus.\n\nSeleziona il testo e tocca Book Companion. La traduzione online invia il testo al traduttore di KOReader. Le wiki possono anticipare la trama.")
            end),
        })
    end
    menu("Assistente di lettura",{
        azione("Riassunto del libro ›",function()
            menu("Libro · senza anticipazioni",{
                azione("Genera libro, ripresa e saga · a pagamento",function() self:richiediIA("tris") end),
                azione("Riassunto fino a qui",function() self:leggiBC(preferito) end),
                azione("Dove eravamo rimasti",function() self:leggiParteBC("recente",preferito) end),
                azione("Altri metodi ›",function() metodi(false) end),
            })
        end),
        azione("Riassunto della saga ›",function()
            menu("Saga · solo fino a qui",{
                azione("Storia dei volumi letti e di questo libro",function() self:leggiParteBC(true,preferito) end),
            })
        end),
        azione("Personaggi e luoghi ›",function()
            menu("Personaggi e luoghi",{
                azione("Oracolo · schede salvate",function() self:oracoloBC() end),
                azione("Voci già incontrate",function() self:indiceLetto() end),
            })
        end),
        azione("Le mie evidenziazioni",function() self:ricapitola(nil,"segni") end),
        azione("Aggiorna contenuti dal NAS",function() self:scaricaOfflineBC(true) end),
        azione("Impostazioni assistente ›",impostazioni),
    })
end

function BookCompanion:ricapitola(termine, tutto)
    local doc = self.ui.document
    local pagina = self.ui.view and self.ui.view.state and self.ui.view.state.page
    if self.ui.rolling and doc.getCurrentPage then pagina = doc:getCurrentPage() end
    pagina = tonumber(pagina)
    if pagina and tutto=="segni" then
        local testo=Offline.segni(self.ui,pagina)
        if testo=="" then return avviso("Nessuna evidenziazione prima di questa pagina.") end
        return paginaTesto("Evidenziazioni precedenti",testo)
    end
end

function BookCompanion:parolaBC(selezione)
    local testo = util.cleanupSelectedText(selezione.text or "")
    if testo == "" then return avviso("Seleziona una parola o un nome nel libro.") end
    local doc = self.ui.document
    local contesto = testo
    if doc.getPrevVisibleWordStart and selezione.pos0 and doc.getTextFromXPointers then
        local ok, prima = pcall(function()
            local inizio = selezione.pos0
            for _i=1,20 do
                local p = doc:getPrevVisibleWordStart(inizio)
                if not p then break end
                inizio = p
            end
            return doc:getTextFromXPointers(inizio,selezione.pos0,false)
        end)
        if ok and type(prima) == "string" and #prima < 1500 then contesto = prima.." "..testo end
    end
    local function traduci(s)
        NetworkMgr:runWhenConnected(function()
            require("ui/translator"):showTranslation(s,true,"auto","it")
        end)
    end
    local voci = {
        azione("Definizione nei dizionari locali",function() self.ui.dictionary:onLookupWord(testo,true) end),
        azione("Traduci in italiano · online",function() traduci(testo) end),
        azione("Chi è? · gratis",function() self:profiloBC(testo,selezione.pos0) end),
        azione("Approfondisci · gratis",function() self:domandeBC(testo,selezione.pos0) end),
        azione("Spiega il passaggio · prima gratis",function() self:oracoloBC(testo,selezione.pos0,"spiega") end),
        azione("Sinossi e riassunto · gratis",function() self:profiloBC(testo,selezione.pos0) end),
        azione("Enciclopedia 40K · possibili spoiler",function()
            self.ui.dictionary:stardictLookup(testo,{"Lexicanum (Book Companion)","Fandom 40K (Book Companion)"},false)
        end),
    }
    if contesto ~= testo then
        table.insert(voci,3,azione("Traduci con il contesto precedente · online",function() traduci(contesto) end))
    end
    menuBC("Book Companion",voci)
end

function BookCompanion:collegaAssistente()
    local h = self.ui.highlight
    if not (h and h.addToHighlightDialog) then return end
    h:addToHighlightDialog("12_book_companion",function(this)
        return { text = "Book Companion", callback = function()
            local selezione = this.selected_text
            if not selezione then return avviso("Seleziona prima il testo.") end
            local copia = { text=selezione.text, pos0=selezione.pos0 }
            this:onClose()
            self:parolaBC(copia)
        end }
    end)
end

function BookCompanion:addToMainMenu(menu_items)
    local leva = function(chiave)
        return {
            checked_func = function() return self:attivo(chiave) end,
            callback = function()
                self.memoria:saveSetting(chiave, not self:attivo(chiave))
                self.memoria:flush()
                if self:attivo(chiave) then
                    self:pianifica(self.giro_scaffale, 1)
                    self:pianifica(self.giro_dizionari, 2)
                end
            end,
        }
    end
    local scarica = leva("scarica_da_solo")
    scarica.text = _("Scarica da solo il seguito e i libri in lettura")
    local colle = leva("collezioni")
    colle.text = _("Metti i libri nelle collezioni delle raccolte")
    local cop = leva("copertine")
    cop.text = _("Metti le copertine dell'app")
    local togli = leva("togli_finiti")
    togli.text = _("Togli i libri finiti dopo 3 giorni (solo quelli scaricati da qui)")
    local diz = leva("dizionari")
    diz.text = _("Prendi i dizionari del 40K (Lexicanum e Fandom)")
    menu_items.book_companion = {
        text = _("Book Companion"),
        sorting_hint = "tools",
        sub_item_table = {
            azione("Biblioteca personalizzata",function() self:catalogoBC(false) end),
            { text = "Ordine di lettura e seguito", enabled_func = function() return self.ui.document ~= nil end,
              callback = function() self:catalogoBC(true) end },
            azione("Assistente di lettura",function() self:assistenteBC() end),
            { text = _("Manda evidenziazioni, parole e tempo letto"), callback = function() self:mandaAMano() end },
            { text = _("Prendi adesso il seguito, i libri in lettura e i dizionari"), callback = function() self:scaricaAMano() end, separator = true },
            scarica,
            colle,
            cop,
            togli,
            diz,
        },
    }
end

return BookCompanion
