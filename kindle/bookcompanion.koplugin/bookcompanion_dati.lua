-- Quel che si manda al NAS, senza rete e senza schermo. Provato con KOReader
-- vero: `test/kosync-evidenziazioni.tsv` e' quel che ha mandato, e l'app lo
-- rilegge nelle sue prove.
local rapidjson = require("rapidjson")

local M = {}

-- quante parole al piu': le piu' recenti
M.PAROLE_MAX = 3000

local function arrotonda(v)
    return math.floor(v * 10000 + 0.5) / 10000
end

-- I riquadri di una pagina del PDF in frazioni della pagina, come li tiene
-- l'app (`toPageRects` in src/lib/pdfHighlights.js): KOReader li scrive nelle
-- misure della pagina, e l'app non sa quanto e' grande la pagina di crengine.
local function riquadri(pboxes, w, h)
    local fuori = {}
    if not (w and h and w > 0 and h > 0) then return fuori end
    for _, b in ipairs(pboxes or {}) do
        if b.w and b.h and b.w > 0 and b.h > 0 then
            fuori[#fuori + 1] = { x = arrotonda(b.x / w), y = arrotonda(b.y / h), w = arrotonda(b.w / w), h = arrotonda(b.h / h) }
        end
    end
    return fuori
end

-- LE EVIDENZIAZIONI DI UN DOCUMENTO: quelle con un disegno (i segnalibri
-- di pagina non ne hanno). Negli ePub i due xpointer; nei PDF le pagine coi
-- loro riquadri (`misura(pagina)` da' larghezza e altezza della pagina), una
-- evidenziazione su due pagine ne ha due.
function M.evidenziazioni(annotazioni, misura)
    local fuori = {}
    for _, a in ipairs(annotazioni or {}) do
        if a.drawer and a.pos0 then
            local v = {
                datetime = a.datetime,
                updated = a.datetime_updated,
                text = a.text,
                note = a.note,
                color = a.color,
                drawer = a.drawer,
                chapter = a.chapter,
            }
            if type(a.pos0) == "string" then
                if type(a.pos1) == "string" then
                    v.xp0, v.xp1 = a.pos0, a.pos1
                    fuori[#fuori + 1] = v
                end
            elseif misura then
                local parti = {}
                if a.ext then
                    for p, e in pairs(a.ext) do parti[#parti + 1] = { page = tonumber(p), pboxes = e.pboxes } end
                    table.sort(parti, function(x, y) return x.page < y.page end)
                else
                    parti[1] = { page = a.pos0.page or a.page, pboxes = a.pboxes }
                end
                local pagine = {}
                for _, p in ipairs(parti) do
                    if p.page then
                        local w, h = misura(p.page)
                        local r = riquadri(p.pboxes, w, h)
                        if #r > 0 then pagine[#pagine + 1] = { page = p.page, rects = rapidjson.array(r) } end
                    end
                end
                if #pagine > 0 then
                    v.pages = rapidjson.array(pagine)
                    fuori[#fuori + 1] = v
                end
            end
        end
    end
    return fuori
end

function M.corpoNote(documento, annotazioni, misura)
    return rapidjson.encode({ document = documento, annotations = rapidjson.array(M.evidenziazioni(annotazioni, misura)) })
end

-- LE PAROLE DEL VOCABOLARIO DI KOREADER (vocabulary_builder.sqlite3): la
-- parola, il libro com'e' scritto li', l'ora in cui l'hai cercata e la frase
-- attorno. `titoli` dice il documento di ogni titolo aperto con il plugin.
function M.righeParole(risultati)
    local fuori = {}
    if not risultati or not risultati.word then return fuori end
    for i = 1, #risultati.word do
        fuori[#fuori + 1] = {
            word = risultati.word[i],
            title = risultati.name and risultati.name[i] or nil,
            time = tonumber(risultati.create_time[i]),
            prev = risultati.prev_context and risultati.prev_context[i] or nil,
            next = risultati.next_context and risultati.next_context[i] or nil,
            highlight = risultati.highlight and risultati.highlight[i] or nil,
        }
    end
    return fuori
end

function M.leggiParole(percorso)
    local ok, SQ3 = pcall(require, "lua-ljsqlite3/init")
    if not ok then return {} end
    local aperto, conn = pcall(SQ3.open, percorso, "ro")
    if not aperto or not conn then return {} end
    local letto, risultati = pcall(conn.exec, conn, [[SELECT vocabulary.word, title.name, vocabulary.create_time,
        vocabulary.prev_context, vocabulary.next_context, vocabulary.highlight
        FROM vocabulary LEFT JOIN title ON vocabulary.title_id = title.id
        ORDER BY vocabulary.create_time DESC LIMIT ]] .. M.PAROLE_MAX)
    conn:close()
    if not letto then return {} end
    return M.righeParole(risultati)
end

function M.corpoParole(parole, titoli)
    local t = {}
    for k, v in pairs(titoli or {}) do t[k] = v end
    return rapidjson.encode({ words = rapidjson.array(parole or {}), titles = rapidjson.object(t) })
end

-- IL TEMPO LETTO (statistics.sqlite3 di KOReader): le pagine della sua
-- statistica, ognuna col suo inizio e quanto ci sei stato, sommate ora per
-- ora ({ "<inizio dell'ora>": secondi }). L'app ne fa i giorni nella sua ora.
-- Le basi di KOReader si aprono in sola lettura: il plugin le legge e basta,
-- e una base che non c'e' resta da fare a KOReader (aperta come di serie
-- nascerebbe vuota)
M.ORA = 3600

function M.righeOre(risultati)
    local fuori = {}
    if not risultati or not risultati.ora then return fuori end
    for i = 1, #risultati.ora do
        fuori[tostring(tonumber(risultati.ora[i]))] = tonumber(risultati.secondi[i])
    end
    return fuori
end

function M.leggiOre(percorso)
    local ok, SQ3 = pcall(require, "lua-ljsqlite3/init")
    if not ok then return {} end
    local aperto, conn = pcall(SQ3.open, percorso, "ro")
    if not aperto or not conn then return {} end
    local letto, risultati = pcall(conn.exec, conn, [[SELECT start_time - start_time % ]] .. M.ORA .. [[ AS ora,
        sum(duration) AS secondi FROM page_stat_data GROUP BY ora]])
    conn:close()
    if not letto then return {} end
    return M.righeOre(risultati)
end

function M.corpoTempo(ore, dispositivo, nome)
    return rapidjson.encode({ device_id = dispositivo, device = nome or "", hours = rapidjson.object(ore or {}) })
end

return M
