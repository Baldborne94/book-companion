-- Lo scaffale del Kindle: quel che l'app scrive sul NAS
-- (src/lib/scaffaleKindle.js, `/bookcompanion/scaffale` sulla 8099) e cosa
-- farne qui. Senza rete e senza schermo: le decisioni, che si provano.
local rapidjson = require("rapidjson")

local M = {}

-- i file che il plugin guarda: quelli che il catalogo offre
M.ESTENSIONI = { epub = true, pdf = true, cbz = true }
-- un volume e' finito da qui, come nell'app (`statoDalKindle`)
M.FINITO = 0.97
-- un volume finito aspetta il suo seguito al piu' tanto (secondi): l'app
-- puo' non sapere ancora quale sia
M.ATTESA_SEGUITO = 60 * 24 * 3600

local function stringa(v)
    return type(v) == "string" and v ~= "" and v or nil
end

function M.leggi(corpo)
    if type(corpo) ~= "string" or corpo == "" then return nil end
    local ok, s = pcall(rapidjson.decode, corpo)
    if not ok or type(s) ~= "table" or type(s.libri) ~= "table" then return nil end
    return s
end

-- Gli indici dello scaffale: per id, per impronta, per peso. Un libro ha il
-- suo file e, se e' una copia per il Kindle, anche l'originale (`altri`): chi
-- ha l'originale ha quel volume. Un'impronta o un peso valgono solo se sono
-- di un libro solo: due file con gli stessi primi kilobyte hanno la stessa
-- impronta di KOReader.
function M.indice(s)
    local perId, perDocumento, perPeso, doppiD, doppiP = {}, {}, {}, {}, {}
    local function forma(v, d, p)
        d = stringa(d)
        if d then
            if perDocumento[d] then doppiD[d] = true else perDocumento[d] = v end
        end
        p = tonumber(p)
        if p and p > 0 then
            if perPeso[p] then doppiP[p] = true else perPeso[p] = { v = v, documento = d } end
        end
    end
    for _, v in ipairs(s and s.libri or {}) do
        if stringa(v.id) then
            perId[v.id] = v
            forma(v, v.documento, v.peso)
            for _, a in ipairs(type(v.altri) == "table" and v.altri or {}) do
                if type(a) == "table" then forma(v, a.documento, a.peso) end
            end
        end
    end
    for d in pairs(doppiD) do perDocumento[d] = nil end
    for p in pairs(doppiP) do perPeso[p] = nil end
    return { perId = perId, perDocumento = perDocumento, perPeso = perPeso, doppi = doppiD }
end

-- Un file del Kindle ({ md5, peso }) -> la sua voce. Prima l'impronta di
-- KOReader; il peso solo per un file di cui l'app non sa ancora l'impronta,
-- o la cui impronta e' anche di un altro (se la sa ed e' un'altra, e' un altro
-- file).
function M.riconosci(f, ind)
    if not (f and ind) then return nil end
    local md5 = stringa(f.md5)
    local v = md5 and ind.perDocumento[md5]
    if v then return v end
    local p = ind.perPeso[tonumber(f.peso) or -1]
    if p and (not p.documento or ind.doppi[p.documento]) then return p.v end
    return nil
end

-- il nome del file sul Kindle: quello dell'originale (una copia sul NAS si
-- chiama con l'id e il peso)
function M.nomeDelFile(v)
    return stringa(v.nome) or v.file
end

function M.finito(percentuale, stato)
    return stato == "complete" or (tonumber(percentuale) or 0) >= M.FINITO
end

local function ordinati(t)
    local k = {}
    for id in pairs(t or {}) do k[#k + 1] = id end
    table.sort(k, function(a, b)
        local x, y = tonumber(t[a]) or 0, tonumber(t[b]) or 0
        if x ~= y then return x < y end
        return a < b
    end)
    return k
end

-- COSA SCARICARE: prima il seguito dei volumi finiti qui (`finiti`: id -> ora),
-- poi i libri da tenere. Mai un libro che c'e' gia' (`presenti`), mai uno che
-- il plugin ha gia' scaricato una volta (`scaricati`): se non c'e' piu',
-- l'hai tolto tu.
function M.daScaricare(s, ind, presenti, scaricati, finiti)
    local fuori, visti = {}, {}
    local function metti(id)
        local v = stringa(id) and ind.perId[id]
        if not v or presenti[id] or scaricati[id] or visti[id] then return end
        if not (stringa(v.percorso) and stringa(v.file)) then return end
        visti[id] = true
        fuori[#fuori + 1] = v
    end
    local seguito = type(s and s.seguito) == "table" and s.seguito or {}
    for _, id in ipairs(ordinati(finiti)) do metti(seguito[id]) end
    for _, id in ipairs(type(s and s.tenere) == "table" and s.tenere or {}) do metti(id) end
    return fuori
end

-- I finiti che non aspettano piu': il seguito c'e', o e' stato scaricato, o
-- il libro non ne ha e l'attesa e' finita.
function M.finitiRimasti(s, finiti, presenti, scaricati, adesso)
    local seguito = type(s and s.seguito) == "table" and s.seguito or {}
    local fuori = {}
    for id, quando in pairs(finiti or {}) do
        local dopo = stringa(seguito[id])
        local fatto = dopo and (presenti[dopo] or scaricati[dopo])
        local scaduto = (adesso - (tonumber(quando) or 0)) > M.ATTESA_SEGUITO
        if not fatto and not scaduto then fuori[id] = quando end
    end
    return fuori
end

-- I FINITI SE NE VANNO (chiesto dal lettore: «sì, toglili dopo qualche
-- giorno»): un libro che il plugin ha scaricato lui (`suo(file, v)`), finito
-- (`finito(file)`), da almeno TOGLI_DOPO, si toglie dal Kindle; l'originale
-- resta sul NAS, e il plugin non lo riscarica (`scaricati`). Mai un libro
-- messo a mano, mai quello aperto o con le evidenziazioni ancora da mandare
-- (`tenuto`). `visti`: file -> ora in cui e' stato visto finito la prima
-- volta; torna cosa togliere e la memoria nuova (chi torna a non essere
-- finito si dimentica).
M.TOGLI_DOPO = 3 * 24 * 3600
function M.finitiDaTogliere(trovati, visti, suo, finito, tenuto, adesso)
    local togli, nuovi = {}, {}
    visti = visti or {}
    for file, v in pairs(trovati or {}) do
        if suo(file, v) and finito(file) then
            local da = tonumber(visti[file]) or adesso
            if adesso - da >= M.TOGLI_DOPO and not tenuto(file) then
                togli[#togli + 1] = file
            else
                nuovi[file] = da
            end
        end
    end
    table.sort(togli)
    return togli, nuovi
end

-- LE COLLEZIONI: ogni file riconosciuto (`trovati`: file -> voce) nella
-- collezione della sua raccolta. Il plugin toglie solo cio' che ha messo lui
-- (`messe`: file -> nome), quando la raccolta cambia; non rimette cio' che
-- hai tolto tu. Torna cosa mettere, cosa togliere e la memoria nuova.
function M.collezioni(trovati, messe)
    local metti, togli, nuove = {}, {}, {}
    messe = messe or {}
    for file, v in pairs(trovati or {}) do
        local nome = stringa(v.raccolta)
        local prima = messe[file]
        if prima and prima ~= nome then togli[#togli + 1] = { file = file, nome = prima } end
        if nome then
            if prima ~= nome then metti[#metti + 1] = { file = file, nome = nome, posto = tonumber(v.posto) } end
            nuove[file] = nome
        end
    end
    -- un file che non si trova piu' (spostato, tolto) si dimentica: KOReader
    -- toglie da solo dalle collezioni i file che non ci sono
    local per = function(a, b)
        if a.nome ~= b.nome then return a.nome < b.nome end
        return a.file < b.file
    end
    table.sort(metti, per)
    table.sort(togli, per)
    return metti, togli, nuove
end

-- L'ORDINE DI UNA COLLEZIONE: i volumi della raccolta nel loro ordine di
-- lettura (`posto`), quelli che il plugin non conosce dopo, come stavano.
function M.ordina(voci, postoDi)
    local con = {}
    for i, v in ipairs(voci) do con[i] = { v = v, i = i, p = postoDi(v) } end
    table.sort(con, function(a, b)
        if a.p and b.p then
            if a.p ~= b.p then return a.p < b.p end
        elseif a.p or b.p then
            return a.p ~= nil
        end
        return a.i < b.i
    end)
    local fuori = {}
    for i, c in ipairs(con) do fuori[i] = c.v end
    return fuori
end

-- LE COPERTINE DELL'APP: ogni file riconosciuto (`trovati`) con la copertina
-- dell'app lassu' (`copertina`) la prende come copertina personalizzata di
-- KOReader. `messe`: file -> { copertina, peso } di quelle messe dal plugin;
-- `esistente(file)`: il peso della copertina personalizzata che c'e', o nil.
-- Una copertina personalizzata che il plugin non ha messo, o che non pesa
-- piu' come la sua, e' tua: non si tocca, e il plugin se la scorda. Una sua
-- che non c'e' piu' l'hai tolta tu: non torna, finche' l'app non ne ha
-- un'altra. Torna quali prendere e la memoria nuova (i file che non si
-- trovano piu' escono).
function M.copertineDaFare(trovati, messe, esistente)
    local fare, nuove = {}, {}
    messe = messe or {}
    for file, v in pairs(trovati or {}) do
        local url = stringa(v.copertina)
        local mia = type(messe[file]) == "table" and messe[file] or nil
        local peso = esistente(file)
        local tua = peso and not (mia and tonumber(mia.peso) == peso)
        if url and not tua then
            if mia then nuove[file] = mia end
            if not (mia and mia.copertina == url) then fare[#fare + 1] = { file = file, copertina = url } end
        end
    end
    table.sort(fare, function(a, b) return a.file < b.file end)
    return fare, nuove
end

return M
