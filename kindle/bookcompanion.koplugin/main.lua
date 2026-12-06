--[[
Book Companion per KOReader: manda al NAS di casa le evidenziazioni di ogni
libro e le parole cercate nel dizionario (il Vocabolario di KOReader), e
l'app le prende da li'. Una strada sola, dal Kindle all'app.

Si appoggia alla sincronizzazione della posizione: stesso server, stesso
utente, stessa chiave (il NAS la conosce gia'). Si manda lo STATO, mai una
mossa: tutte le evidenziazioni del libro, tutte le parole; il NAS tiene
l'ultimo, e cio' che e' gia' partito uguale non riparte.

Quando: alla chiusura del libro, poco dopo un'evidenziazione cambiata, poco
dopo una parola cercata, quando torna la rete; e dal menu, a mano. Senza rete
il libro resta in coda (in bookcompanion.lua) e parte al prossimo giro.
]]
local DataStorage = require("datastorage")
local InfoMessage = require("ui/widget/infomessage")
local LuaSettings = require("luasettings")
local NetworkMgr = require("ui/network/manager")
local UIManager = require("ui/uimanager")
local WidgetContainer = require("ui/widget/container/widgetcontainer")
local logger = require("logger")
local md5 = require("ffi/sha2").md5
local Dati = require("bookcompanion_dati")
local _ = require("gettext")

local ATTESA_NOTE = 10
local ATTESA_PAROLE = 20

local BookCompanion = WidgetContainer:extend{
    name = "bookcompanion",
    is_doc_only = false,
}

function BookCompanion:init()
    self.memoria = LuaSettings:open(DataStorage:getSettingsDir() .. "/bookcompanion.lua")
    self.manda_note = function() self:preparaNote() self:mandaTutto() end
    self.manda_parole = function() self:mandaTutto() end
    if self.ui and self.ui.menu then self.ui.menu:registerToMainMenu(self) end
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

function BookCompanion:pianifica(cosa, secondi)
    UIManager:unschedule(cosa)
    UIManager:scheduleIn(secondi, cosa)
end

function BookCompanion:onReaderReady()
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
    UIManager:unschedule(self.manda_note)
    self:preparaNote()
    self:mandaTutto()
end

function BookCompanion:onNetworkConnected()
    self:pianifica(self.manda_parole, 2)
end

function BookCompanion:onCloseWidget()
    UIManager:unschedule(self.manda_note)
    UIManager:unschedule(self.manda_parole)
end

function BookCompanion:mandaAMano()
    self:preparaNote()
    NetworkMgr:runWhenConnected(function()
        local esito = self:mandaTutto()
        local righe = {}
        if esito.libri > 0 then righe[#righe + 1] = esito.libri == 1 and _("Evidenziazioni di un libro mandate.") or (esito.libri .. _(" libri con le evidenziazioni mandati.")) end
        if esito.parole then righe[#righe + 1] = esito.parole .. _(" parole mandate.") end
        if esito.errore then righe[#righe + 1] = esito.errore end
        if #righe == 0 then righe[1] = _("Niente di nuovo: l'app ha gia' tutto.") end
        UIManager:show(InfoMessage:new{ text = table.concat(righe, "\n") })
    end)
end

function BookCompanion:addToMainMenu(menu_items)
    menu_items.book_companion = {
        text = _("Book Companion: manda evidenziazioni e parole"),
        sorting_hint = "tools",
        callback = function() self:mandaAMano() end,
    }
end

return BookCompanion
