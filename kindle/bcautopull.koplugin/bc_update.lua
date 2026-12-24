-- Solo HTTPS verso il NAS abbinato via USB. Non inviare le credenziali KOReader.
local M = {}
local base = "plugins/bookcompanion.koplugin/main.lua"
local function read(path)
    local f = io.open(path, "rb")
    if not f then return nil end
    local text = f:read("*a")
    f:close()
    return text
end

local function write(path, data)
    local f = assert(io.open(path, "wb"))
    local ok = f:write(data)
    assert(f:close())
    assert(ok and read(path) == data)
end

local function headers(sock)
    assert(assert(sock:receive("*l")):match("^HTTP/1%.[01] 200 "))
    local h = {}
    for _ = 1, 64 do
        local line = assert(sock:receive("*l"))
        if line == "" then return h end
        local name, value = line:match("^([^:]+):%s*(.*)")
        if name then h[name:lower()] = value end
    end
    error("intestazioni")
end

function M.download(host)
    assert(host:match("^[%w%-]+%.[%w%-]+%.ts%.net$"))
    local tcp = assert(require("socket").tcp())
    tcp:settimeout(10)
    assert(tcp:connect("127.0.0.1", 1055))
    assert(tcp:send("CONNECT " .. host .. ":443 HTTP/1.1\r\nHost: " .. host .. ":443\r\n\r\n"))
    headers(tcp)
    local tls = assert(require("ssl").wrap(tcp, {
        mode = "client", protocol = "tlsv1_2", verify = "peer", cafile = "data/ca-bundle.crt",
    }))
    tls:settimeout(12)
    tls:sni(host)
    assert(tls:dohandshake())
    local san = assert(tls:getpeercertificate():extensions()["2.5.29.17"])
    local matched = false
    for _, name in ipairs(san.dNSName or {}) do
        if name:lower() == host then matched = true end
    end
    assert(matched, "nome certificato")
    assert(tls:send("GET /kindle/aggiornamento.json HTTP/1.0\r\nHost: " .. host .. "\r\nConnection: close\r\nAccept-Encoding: identity\r\n\r\n"))
    local h = headers(tls)
    local size = tonumber(h["content-length"])
    assert(size and size > 0 and size <= 1048576 and not h["transfer-encoding"])
    local body = assert(tls:receive(size))
    tls:close()
    return require("rapidjson").decode(body)
end

function M.install(payload)
    local sha = require("ffi/sha2").sha256
    assert(payload.formato == 1 and type(payload.codice) == "string")
    assert(sha(payload.codice) == payload.sha256 and payload.codice:byte() ~= 27)
    local old = assert(read(base))
    if old == payload.codice then return false end
    assert(loadstring(payload.codice, "@bookcompanion"))
    write(base .. ".previous", old)
    write(base .. ".part", payload.codice)
    assert(os.rename(base .. ".part", base))
    return true
end

local pid
function M.start(sync)
    local host = (read("plugins/bcautopull.koplugin/nas.txt") or ""):match("^([%w%.%-]+)%s*$")
    if not host or not sync or not sync.settings or sync.settings.custom_server ~= "http://" .. host .. ":8099" then return end
    local ffiutil = require("ffi/util")
    local UI = require("ui/uimanager")
    local last = require("datastorage"):getSettingsDir() .. "/bc_update.time"
    local age = os.time() - (tonumber(read(last)) or 0)
    if pid or (age >= 0 and age < 30 * 60) then return end
    pid = ffiutil.runInSubProcess(function()
        local ok = pcall(function()
            local changed = M.install(M.download(host))
            write(last, tostring(os.time()))
            if changed then require("logger").info("BC Auto: aggiornato, attivo al prossimo avvio") end
        end)
        if not ok then require("logger").warn("BC Auto: verifica aggiornamento fallita") end
    end)
    local function done()
        if not pid then return end
        if ffiutil.isSubProcessDone(pid) then pid = nil else UI:scheduleIn(3, done) end
    end
    UI:scheduleIn(3, done)
end
return M
