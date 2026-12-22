---Standalone runtime module for synchronized Custom drawings in the DCS mission environment.
---Lazily injected via DCS Fiddle by markups-server.cjs without depending on markboard.lua.
---Uses a high markID offset (500000+) to avoid colliding with player or mission-editor marks.

---@class OlympusMarkupPoint
---@field lat number Latitude in decimal degrees.
---@field lng number Longitude in decimal degrees.

---@alias OlympusMarkupShape "line" | "arrow" | "circle" | "polygon" | "text"

---@class OlympusMarkupSpec
---@field id? integer Server-assigned logical markup ID.
---@field shape OlympusMarkupShape Drawing geometry type.
---@field coalition? integer DCS coalition visibility (-1 = all, 1 = red, 2 = blue).
---@field name string Human-readable label shown in the Olympus UI.
---@field points OlympusMarkupPoint[] Ordered latitude/longitude vertices.
---@field radius? number Circle radius in meters (used when shape == "circle").
---@field color number[] Stroke or text RGBA color array in [0, 1].
---@field fillColor number[] Fill or text-background RGBA color array in [0, 1].
---@field lineType integer DCS line style enum (0–6).
---@field text? string Text content (used when shape == "text").
---@field fontSize? integer Font size in points (used when shape == "text").
---@field markIDs? integer[] Active DCS F10 mark IDs belonging to this drawing.

---@class OlympusMarkupSnapshot
---@field version integer Monotonic state version incremented on every mutation.
---@field dirty boolean True once at least one drawing mutation or load has occurred.
---@field items OlympusMarkupSpec[] Ordered public markup entries without runtime markIDs.

---@class OlympusMarkupErrorResult
---@field error string Human-readable failure reason.
---@field snapshot OlympusMarkupSnapshot Current live snapshot after the rejected operation.

---@class OlympusMarkupsModule
---@field nextMarkId integer Last allocated DCS F10 mark ID.
---@field nextId integer Next logical markup ID to assign.
---@field version integer Monotonic state version counter.
---@field dirty boolean Whether this mission session has been modified or loaded.
---@field items table<integer, OlympusMarkupSpec> Active drawings keyed by logical ID.
---@field order integer[] Insertion-ordered list of active logical IDs.

if not _G.OlympusMarkups then
  ---@type OlympusMarkupsModule
  local M = {
    nextMarkId = 500000,
    nextId = 1,
    version = 0,
    dirty = false,
    items = {},
    order = {}
  }

  ---Allocate the next unused DCS F10 mark ID above the reserved offset.
  ---@return integer markId Newly allocated DCS mark ID.
  local function allocMarkId()
    M.nextMarkId = M.nextMarkId + 1
    return M.nextMarkId
  end

  ---Convert a lat/lng point into DCS internal world coordinates (vec3 at sea level).
  ---@param p OlympusMarkupPoint Geographic coordinate.
  ---@return table vec3 DCS world coordinate returned by coord.LLtoLO.
  local function toLO(p)
    return coord.LLtoLO(p.lat, p.lng, 0)
  end

  ---Add one leading and one trailing space to each line for DCS F10 text background padding.
  ---@param text string Raw text entered by the user.
  ---@return string padded Text with one space around each line.
  local function padTextLines(text)
    local normalized = text:gsub("\r\n", "\n")
    if normalized == "" then return "" end
    return " " .. normalized:gsub("\n", " \n ") .. " "
  end

  ---Remove all live DCS F10 marks associated with a drawing entry.
  ---@param item OlympusMarkupSpec|nil Drawing entry whose marks should be removed.
  function M.clearShape(item)
    if not item or not item.markIDs then return end
    for _, mid in ipairs(item.markIDs) do
      pcall(trigger.action.removeMark, mid)
    end
    item.markIDs = {}
  end

  ---Create the DCS F10 marks for a drawing specification and return their IDs.
  ---@param item OlympusMarkupSpec Drawing specification to render.
  ---@return integer[] markIDs DCS mark IDs created for this drawing.
  function M.drawShape(item)
    local markIDs = {}
    local coal = item.coalition
    if coal == nil then coal = -1 end
    local pts = {}
    for i, p in ipairs(item.points) do
      pts[i] = toLO(p)
    end

    if item.shape == "line" then
      for i = 1, #pts - 1 do
        local mid = allocMarkId()
        trigger.action.lineToAll(coal, mid, pts[i], pts[i + 1], item.color, item.lineType)
        markIDs[#markIDs + 1] = mid
      end
    elseif item.shape == "arrow" then
      -- DCS arrowToAll points at startPoint from endPoint, so pass pts[i], pts[i-1] for tail-to-head arrows.
      for i = #pts, 2, -1 do
        local mid = allocMarkId()
        trigger.action.arrowToAll(coal, mid, pts[i], pts[i - 1], item.color, item.fillColor, item.lineType)
        markIDs[#markIDs + 1] = mid
      end
    elseif item.shape == "circle" then
      local mid = allocMarkId()
      trigger.action.circleToAll(coal, mid, pts[1], item.radius, item.color, item.fillColor, item.lineType)
      markIDs[#markIDs + 1] = mid
    elseif item.shape == "polygon" then
      local mid = allocMarkId()
      local args = { 7, coal, mid }
      for i = 1, #pts do
        args[#args + 1] = pts[i]
      end
      args[#args + 1] = item.color
      args[#args + 1] = item.fillColor
      args[#args + 1] = item.lineType
      -- DCS uses Lua 5.1, so global unpack is used instead of table.unpack.
      trigger.action.markupToAll(unpack(args))
      markIDs[#markIDs + 1] = mid
    elseif item.shape == "text" then
      local mid = allocMarkId()
      local text = padTextLines(item.text or "")
      trigger.action.textToAll(coal, mid, pts[1], item.color, item.fillColor, item.fontSize or 16, true, text)
      markIDs[#markIDs + 1] = mid
    end

    return markIDs
  end

  ---Return a shallow public copy of a drawing entry without internal DCS markIDs.
  ---@param item OlympusMarkupSpec Stored drawing entry.
  ---@return OlympusMarkupSpec publicCopy Serializable drawing representation.
  local function copyPublic(item)
    return {
      id = item.id,
      shape = item.shape,
      coalition = item.coalition,
      name = item.name,
      points = item.points,
      radius = item.radius,
      color = item.color,
      fillColor = item.fillColor,
      lineType = item.lineType,
      text = item.text,
      fontSize = item.fontSize
    }
  end

  ---Build the ordered public state snapshot returned to Olympus server.
  ---@return OlympusMarkupSnapshot snapshot Current mission drawings snapshot.
  function M.snapshot()
    local list = {}
    for _, id in ipairs(M.order) do
      local item = M.items[id]
      if item then
        list[#list + 1] = copyPublic(item)
      end
    end
    return { version = M.version, dirty = M.dirty, items = list }
  end

  ---Add a new custom drawing to DCS and record it in the live table.
  ---@param spec OlympusMarkupSpec Validated drawing specification.
  ---@return OlympusMarkupSnapshot snapshot Updated mission drawings snapshot.
  function M.create(spec)
    local id = M.nextId
    M.nextId = M.nextId + 1
    spec.id = id
    spec.markIDs = M.drawShape(spec)
    M.items[id] = spec
    M.order[#M.order + 1] = id
    M.dirty = true
    M.version = M.version + 1
    return M.snapshot()
  end

  ---Replace an existing custom drawing in place by redrawing its DCS marks.
  ---@param id integer Logical drawing ID to update.
  ---@param spec OlympusMarkupSpec Replacement drawing specification.
  ---@return OlympusMarkupSnapshot|OlympusMarkupErrorResult result Updated snapshot, or error if missing.
  function M.update(id, spec)
    local existing = M.items[id]
    if not existing then
      return { error = "Markup not found", snapshot = M.snapshot() }
    end
    M.clearShape(existing)
    spec.id = id
    spec.markIDs = M.drawShape(spec)
    M.items[id] = spec
    M.dirty = true
    M.version = M.version + 1
    return M.snapshot()
  end

  ---Delete a custom drawing and clear its DCS marks if present.
  ---@param id integer Logical drawing ID to remove.
  ---@return OlympusMarkupSnapshot snapshot Updated mission drawings snapshot.
  function M.remove(id)
    local existing = M.items[id]
    if existing then
      M.clearShape(existing)
      M.items[id] = nil
      for i, oid in ipairs(M.order) do
        if oid == id then
          table.remove(M.order, i)
          break
        end
      end
      M.version = M.version + 1
    end
    return M.snapshot()
  end

  ---Restore a batch of saved drawings into an untouched mission session.
  ---@param list OlympusMarkupSpec[] Batch of drawing specifications to draw.
  ---@param isFirst boolean True for the initial batch; rejects if mission already has drawings.
  ---@return OlympusMarkupSnapshot|OlympusMarkupErrorResult result Updated snapshot, or error if already dirty.
  function M.loadBatch(list, isFirst)
    if isFirst then
      if M.dirty or #M.order > 0 then
        return { error = "Mission already has custom drawings", snapshot = M.snapshot() }
      end
      M.dirty = true
    end
    for _, spec in ipairs(list) do
      local id = M.nextId
      M.nextId = M.nextId + 1
      spec.id = id
      spec.markIDs = M.drawShape(spec)
      M.items[id] = spec
      M.order[#M.order + 1] = id
    end
    M.version = M.version + 1
    return M.snapshot()
  end

  _G.OlympusMarkups = M
end
return _G.OlympusMarkups.snapshot()
