---On-demand DCS mission user-flag helpers executed via DCS Fiddle.
---Kept stateless with no globals so it never pollutes the mission environment.

---Read the current numeric value for each requested user flag name in order.
---Returns an ordered array so numeric flag names (e.g. "1") always serialize unambiguously as JSON.
---@param names string[] Ordered list of DCS user flag names to query.
---@return number[] values Current numeric flag values aligned with `names` (0 if unset).
local function getFlags(names)
  local result = {}
  for i, name in ipairs(names) do
    result[i] = tonumber(trigger.misc.getUserFlag(name)) or 0
  end
  return result
end

---Set a DCS mission user flag to a numeric value and read back the resulting value.
---@param name string DCS user flag name to update.
---@param value number Non-negative numeric value to assign.
---@return number current Value confirmed by DCS after updating.
local function setFlag(name, value)
  trigger.action.setUserFlag(name, value)
  return tonumber(trigger.misc.getUserFlag(name)) or 0
end

return { getFlags = getFlags, setFlag = setFlag }
