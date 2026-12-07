-- I dizionari del 40K: Lexicanum e Fandom come l'app li scrive sul NAS
-- (src/lib/dizionariKindle.js, `/bookcompanion/dizionari/` sulla 8099), coi
-- veli di quel che hai letto. Ogni dizionario ha il suo manifesto
-- (`versione.json`: la versione e ogni file col suo peso), scritto per ultimo.
-- Qui le decisioni, senza rete e senza schermo, che si provano.
local rapidjson = require("rapidjson")

local M = {}

M.CARTELLE = { "bookcompanion-lexicanum", "bookcompanion-fandom" }
M.MANIFESTO = "versione.json"
M.PARTE = ".part"

-- un nome di file del manifesto vale solo se e' di quel dizionario e sta
-- nella sua cartella (senza barre non se ne esce): il manifesto arriva dalla rete
local function nomeBuono(cartella, nome)
    return type(nome) == "string" and nome:sub(1, #cartella + 1) == cartella .. "." and not nome:find("[/\\]")
end

-- il manifesto, se e' intero: una versione, e i tre file che servono
function M.leggi(cartella, corpo)
    if type(corpo) ~= "string" or corpo == "" then return nil end
    local ok, m = pcall(rapidjson.decode, corpo)
    if not ok or type(m) ~= "table" or type(m.versione) ~= "string" or m.versione == "" or type(m.file) ~= "table" then return nil end
    local file, visti = {}, {}
    for _, f in ipairs(m.file) do
        local peso = type(f) == "table" and tonumber(f.peso)
        if not (nomeBuono(cartella, f.nome) and peso and peso >= 0 and peso == math.floor(peso)) or visti[f.nome] then return nil end
        visti[f.nome] = true
        file[#file + 1] = { nome = f.nome, peso = peso }
    end
    for _, est in ipairs({ ".ifo", ".idx", ".dict.dz" }) do
        if not visti[cartella .. est] then return nil end
    end
    return { versione = m.versione, file = file }
end

-- DA SCARICARE: una versione che non e' quella presa l'ultima volta (`fatta`),
-- o un file del manifesto che qui manca o pesa diverso (`presenti`: nome ->
-- peso). Si decide sullo stato: un dizionario tolto a mano torna.
function M.daScaricare(m, fatta, presenti)
    if not m then return false end
    if m.versione ~= fatta then return true end
    for _, f in ipairs(m.file) do
        if (presenti or {})[f.nome] ~= f.peso then return true end
    end
    return false
end

-- l'ordine in cui i file scaricati prendono il loro nome: il cartellino
-- (.ifo) per ultimo, perche' KOReader guarda quello
function M.inOrdine(m)
    local fuori = {}
    for _, f in ipairs(m.file) do
        if not f.nome:match("%.ifo$") then fuori[#fuori + 1] = f end
    end
    for _, f in ipairs(m.file) do
        if f.nome:match("%.ifo$") then fuori[#fuori + 1] = f end
    end
    return fuori
end

-- DA TOGLIERE dopo: i file del dizionario che il manifesto non ha piu' (un
-- .syn che non serve) e i pezzi rimasti di uno scaricamento interrotto. Mai
-- un file che non e' di quel dizionario.
function M.daTogliere(cartella, m, nomi)
    local tenere = {}
    for _, f in ipairs(m.file) do tenere[f.nome] = true end
    local fuori = {}
    for _, nome in ipairs(nomi or {}) do
        if nomeBuono(cartella, nome) and not tenere[nome] then fuori[#fuori + 1] = nome end
    end
    table.sort(fuori)
    return fuori
end

-- arrivato: ogni file col suo peso
function M.arrivato(m, presenti)
    for _, f in ipairs(m.file) do
        if (presenti or {})[f.nome] ~= f.peso then return false end
    end
    return true
end

return M
