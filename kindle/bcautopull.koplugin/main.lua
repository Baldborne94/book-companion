local UI = require("ui/uimanager")
local Network = require("ui/network/manager")
local Widget = require("ui/widget/container/widgetcontainer")
local log = require("logger")
local Auto = Widget:extend{ name = "bcautopull", is_doc_only = true }

local function enabled(k)
    local s = k and k.settings
    return s and s.auto_sync and s.sync_forward == 2 and s.custom_server
        and s.username and s.userkey and k.syncToProgress
end

function Auto:cancel()
    if self.timer then UI:unschedule(self.timer) end
    self.timer = nil
    self.request = nil
end

function Auto:schedule(delay)
    self:cancel()
    if not self.ready or self.asleep then return end
    self.timer = function()
        self.timer = nil
        local ok = pcall(self.check, self)
        if not ok then log.warn("BC Auto: controllo non disponibile") end
    end
    UI:scheduleIn(delay, self.timer)
end

function Auto:check()
    if not self.ready or self.asleep then return end
    local k = self.ui.kosync
    if not enabled(k) then return end
    self:schedule(self.retry and 30 or 120)
    self.retry = false
    if not Network:isConnected() then return end
    local doc = k:getDocumentDigest()
    if not doc then return end
    local before = k:getLastProgress()
    local s = k.settings
    local server, user = s.custom_server, s.username
    local client = require("KOSyncClient"):new{custom_url=server, service_spec=k.path .. "/api.json"}
    local token = {}
    self.request = token
    client:get_progress(user, s.userkey, doc, function(ok, body)
        if self.request ~= token then return end
        self.request = nil
        if not ok or type(body) ~= "table" then
            log.warn("BC Auto: lettura NAS fallita")
            return
        end
        if not enabled(k) or self.ui.kosync ~= k or k.settings.custom_server ~= server
            or k.settings.username ~= user or doc ~= k:getDocumentDigest()
            or body.document ~= doc or not tostring(body.device_id):match("^bc:") then return end
        local pct, stamp = tonumber(body.percentage), tonumber(body.timestamp)
        if not pct or pct > 1 or pct <= k:getLastPercent() or not stamp
            or stamp <= (k.last_page_turn_timestamp or 0) then return end
        if before ~= k:getLastProgress() or type(body.progress) ~= "string"
            or body.progress == "" or tostring(before) == body.progress then return end
        if self.ui.document.info.has_pages and not tonumber(body.progress) then return end
        if pcall(k.syncToProgress, k, body.progress) then
            log.info("BC Auto: posizione Book Companion ricevuta")
        end
    end)
end

function Auto:restart()
    -- Separato dal recupero: un errore nello scaricamento non ferma la lettura.
    if not self.ota then
        self.ota = function()
            if self.ready and not self.asleep and Network:isConnected() then
                local ok = pcall(function() require("bc_update").start(self.ui.kosync) end)
                if not ok then log.warn("BC Auto: aggiornamento non disponibile") end
            end
        end
    end
    UI:unschedule(self.ota)
    UI:scheduleIn(18, self.ota)
    self.retry = true
    self:schedule(9)
end

function Auto:onReaderReady()
    self.ready = true
    self:restart()
end
function Auto:onResume()
    self.asleep = false
    self:restart()
end
function Auto:onNetworkConnected() self:restart() end
function Auto:onSuspend()
    self.asleep = true
    self:cancel()
end
function Auto:onCloseDocument()
    if self.ota then UI:unschedule(self.ota) end
    self.ready = false
    self:cancel()
end
Auto.onCloseWidget = Auto.onCloseDocument
return Auto
