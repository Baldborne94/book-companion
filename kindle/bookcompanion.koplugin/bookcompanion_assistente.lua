-- Decisioni locali e testo già superato. Nessuna chiamata di rete.
local M = { versione = "2026.12.27.5" }

local function pulito(s)
    if type(s) ~= "string" then return "" end
    return (s:gsub("%s+", " "):gsub("^ ", ""):gsub(" $", ""))
end

function M.gruppo(v, campo)
    local s = pulito(v[campo])
    if s == "" and campo == "saga" then s = pulito(v.raccolta) end
    return s
end

function M.elenco(s, campo, valore)
    local lista = {}
    for _, v in ipairs(s.libri or {}) do
        if type(v.id) == "string" and pulito(v.titolo) ~= "" and
            (not campo or v[campo] == valore or (type(valore) == "string" and M.gruppo(v,campo) == valore)) then
            lista[#lista+1] = v
        end
    end
    table.sort(lista, function(a,b)
        if campo == "saga" or campo == "serie" then
            local x, y = tonumber(a.ordine or a.posto) or math.huge, tonumber(b.ordine or b.posto) or math.huge
            if x ~= y then return x < y end
        end
        return a.titolo:lower() < b.titolo:lower()
    end)
    return lista
end

function M.scaricabile(v)
    local p = pulito(v.percorso)
    if v.scaricabile == false or not p:match("^/libri/") or p:find("[?#%c\\]") then return false end
    local decoded = p:gsub("%%(%x%x)", function(x) return string.char(tonumber(x,16)) end)
    if decoded:find("/../",1,true) or decoded:find("[\\%c]") then return false end
    local ext = p:lower():match("%.([a-z]+)$")
    return ext == "epub" or ext == "pdf" or (ext == "cbz" and v.scaricabile == true)
end

local function testoPagina(doc, n)
    if doc.getPageXPointer and doc.getTextFromXPointers then
        local a, b = doc:getPageXPointer(n), doc:getPageXPointer(n+1)
        if not a or not b or a == "" or b == "" or a == b then return "" end
        return pulito(doc:getTextFromXPointers(a,b,false))
    end
    local righe = doc:getPageTextBoxes(n)
    local parole = {}
    for _, r in ipairs(righe or {}) do
        for _, w in ipairs(r) do parole[#parole+1] = w.word or "" end
    end
    return pulito(table.concat(parole, " "))
end

-- Un blocco alla volta per non trattenere il libro in memoria.
function M.blocco(doc, da, fino)
    local pagine = {}
    for i=da,fino do
        local ok, s = pcall(testoPagina,doc,i)
        if ok and s ~= "" and #s <= 16000 then pagine[#pagine+1] = {n=i,testo=s} end
    end
    return pagine
end

function M.passato(doc, pagina)
    local pagine, byte = {}, 0
    if not pagina or pagina < 2 then return pagine end
    for i = pagina-1, math.max(1,pagina-24), -1 do
        local ok, s = pcall(testoPagina,doc,i)
        if ok and s ~= "" and #s <= 16000 then
            table.insert(pagine, 1, { n=i, testo=s })
            byte = byte + #s
            if byte >= 40000 then break end
        end
    end
    return pagine
end

-- Riassunto estrattivo: rilevanza delle parole ricorrenti e copertura
-- di più pagine, poi ordine cronologico. Mai completare col testo successivo.
function M.nomi(pagine)
    -- Indice locale per le saghe prive di un dizionario dedicato.
    local visti, lista = {}, {}
    local comuni = { The=true, There=true, Then=true, What=true, When=true, They=true,
        That=true, This=true, Here=true, Where=true, With=true, From=true, Their=true,
        Come=true, Quando=true, Quella=true, Questo=true, Anche=true, Sono=true }
    for _,p in ipairs(pagine) do
        local pagina = {}
        for parola in p.testo:gmatch("%u%l%l%l+") do
            if not comuni[parola] and not pagina[parola] then
                pagina[parola] = true
                visti[parola] = (visti[parola] or 0)+1
                if visti[parola] == 2 then lista[#lista+1] = parola end
            end
        end
    end
    table.sort(lista)
    return lista
end

-- Conserva al massimo dodici citazioni, con priorità alla prima,
-- all'ultima e alle frasi descrittive. Non accumulare pagine intere.
function M.riferimenti(lista, pagine, termine)
    local nome=pulito(termine):lower()
    if nome=="" then return end
    for _,p in ipairs(pagine) do
        for frase in (p.testo.." "):gmatch("[^%.!?]+[%.!?]*") do
            frase=pulito(frase)
            local s=frase:lower()
            local i,j=s:find(nome,1,true)
            local titolo=s:match("^chapter%s") or s:match("^capitolo%s") or (i and i>1 and s:sub(i-1,i-1)=="/")
            if i and not titolo and #s>#nome+12 and #s<=650 and
               (i==1 or not s:sub(i-1,i-1):match("%w")) and not s:sub(j+1,j+1):match("%w") then
                local doppio=false
                for _,v in ipairs(lista) do if v.testo==frase then doppio=true end end
                if not doppio then
                    local peso=math.min(#s,230)+(i<=40 and 50 or 0)
                    lista[#lista+1]={n=p.n,testo=frase,peso=peso}
                    if #lista>12 then
                        local minimo=2
                        for z=3,#lista-1 do
                            if lista[z].peso<lista[minimo].peso then minimo=z end
                        end
                        table.remove(lista,minimo)
                    end
                end
            end
        end
    end
end

function M.estratti(pagine, termine, limite)
    local candidati, frequenza, scelti = {}, {}, {}
    local cerca = pulito(termine):lower()
    for _, p in ipairs(pagine) do
        for frase in p.testo:gmatch("[^%.!?]+[%.!?]+") do
            frase = pulito(frase)
            if #frase >= 25 and #frase <= 340 and (cerca == "" or frase:lower():find(cerca,1,true)) then
                local parole = {}
                for parola in frase:lower():gmatch("%a%a%a%a%a+") do
                    if not parole[parola] then frequenza[parola] = (frequenza[parola] or 0)+1 end
                    parole[parola] = true
                end
                candidati[#candidati+1] = { testo=frase, parole=parole, n=p.n }
            end
        end
    end
    for _, f in ipairs(candidati) do
        local peso = 0
        for w in pairs(f.parole) do peso = peso + math.min(8,frequenza[w]) end
        f.peso = peso / math.sqrt(#f.testo)
    end
    table.sort(candidati, function(a,b)
        if cerca ~= "" or a.peso == b.peso then return a.n > b.n end
        return a.peso > b.peso
    end)
    local viste = {}
    for _, f in ipairs(candidati) do
        if not viste[f.n] and not viste[f.testo] then
            scelti[#scelti+1] = f
            viste[f.n], viste[f.testo] = true, true
            if #scelti == (limite or 6) then break end
        end
    end
    table.sort(scelti,function(a,b) return a.n < b.n end)
    local righe = {}
    for _, f in ipairs(scelti) do righe[#righe+1] = "p. "..f.n.." · "..f.testo end
    return table.concat(righe,"\n\n")
end

return M
