// Optional presentation metadata on existing aircraft points. Never accept arbitrary links or markup for CTAs.
export function walkaroundSettings(settings, action, publicOnly = false) {
  if (settings == null) return null;
  const { version, mode } = settings;
  if (version !== 1 || typeof mode !== "string") throw new Error("Unsupported walkaround settings.");
  const result = { version, mode };
  function numeric(key, min, max) {
    const value = settings[key];
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max)
      throw new Error("Check " + key + " (" + min + " to " + max + ").");
    result[key] = value;
  }
  const move = String(action).startsWith("MOVE:");
  if (mode === "move" && move) {
    if (!["walk","turnLeft","turnRight","return","fade","compare","dayNight","open","close","sit","stand"].includes(settings.transition))
      throw new Error("Choose a movement.");
    result.transition = settings.transition;
  } else if (mode === "inspect" && action === "SEAT_ROW") {
    // Same focus controls for cabin views and walk scenes.
  } else if (mode === "measure" && action === "DETAIL") {
    const { dimension, unit, source, verifiedOn } = settings;
    if (!["screen","pitch","width","bed","recline","legrest","length"].includes(dimension))
      throw new Error("Choose a measurement.");
    const angle = dimension === "recline";
    if (angle ? unit !== "deg" : !["in","cm"].includes(unit)) throw new Error("Check the measurement unit.");
    numeric("value",0.01,angle ? 180 : 1000);
    for (const key of ["ax","ay","bx","by"]) numeric(key,0,100);
    if (Math.hypot(result.ax-result.bx,result.ay-result.by)<1) throw new Error("Place two distinct endpoints.");
    if (!angle) numeric("offset",-35,35);
    else result.clockwise = settings.clockwise !== false;
    if (typeof source !== "string" || source.length>1200 || !/^https:\/\/[^\s?#@]+$/.test(source))
      throw new Error("Use a public HTTPS source without credentials or query parameters.");
    try { if (!new URL(source).hostname) throw new Error(); }
    catch (_) { throw new Error("Enter a valid public source URL."); }
    // Older guides can carry a date. New measurements only need a source.
    if (verifiedOn != null && verifiedOn !== "") {
      const day = new Date(verifiedOn);
      if (typeof verifiedOn !== "string" || !/^\d{4}-\d\d-\d\d$/.test(verifiedOn) ||
          !Number.isFinite(day.valueOf()) || day.toISOString().slice(0,10)!==verifiedOn || day.valueOf()>Date.now())
        throw new Error("Invalid historical measurement date.");
      if (!publicOnly) result.verifiedOn = verifiedOn;
    }
    result.dimension=dimension;
    result.unit=unit;
    if (!publicOnly) result.source = source;
  } else if (mode === "video" && action === "DETAIL" && !publicOnly) {
    if (!validClipId(settings.assetId)) throw new Error("Choose a video from the public Asset Library.");
    return { ...result, assetId: settings.assetId.toLowerCase() };
  } else if (["service","trip"].includes(mode) && action === "DETAIL") {
    return result;
  } else throw new Error("Point action and walkaround settings do not match.");
  numeric("zoom",1,3);
  numeric("duration",0,1800);
  if (mode !== "measure") {
    numeric("focusX",0,100);
    numeric("focusY",0,100);
  }
  return result;
}

const validClipId = id => typeof id === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);

// Re-resolve at read time. Retired, private, missing and signed media fall back to the note.
export async function walkaroundClips(rows, select) {
  const clips = new Map();
  const ids = [...new Set(rows.map(row => row.walkaround_settings)
    .filter(s => s?.version===1 && s.mode==="video" && validClipId(s.assetId))
    .map(s => s.assetId.toLowerCase()))];
  for (let i=0; i<ids.length; i+=50) {
    const batch = ids.slice(i,i+50);
    const assets = await select("platform_assets", {
      select:"id,public_url,mime_type", status:"eq.ACTIVE", visibility:"eq.PUBLIC", asset_type:"eq.VIDEO",
      id:"in.("+batch.join(",")+")", limit:"50"
    });
    for (const asset of assets) {
      const url = asset.public_url;
      if (!batch.includes(asset.id) || !/^https:\/\/[^/?#@\\\s]+\/[^?#\\\s]+\.(mp4|webm)$/i.test(url) ||
          !/^video\/(mp4|webm)$/i.test(asset.mime_type)) continue;
      try { clips.set(asset.id, new URL(url).href); } catch (_) { /* invalid media */ }
    }
  }
  return clips;
}

export function publicWalkaroundPoint(row, clips) {
  const { walkaround_settings, ...point } = row;
  if (walkaround_settings == null) return point;
  try {
    if (walkaround_settings.mode==="video") {
      const {assetId} = walkaroundSettings(walkaround_settings, point.action);
      const url = clips?.get?.(assetId);
      return url && point.description?.trim() ? { ...point, walkaround_settings:{version:1,mode:"video",url} } : point;
    }
    return { ...point, walkaround_settings: walkaroundSettings(walkaround_settings, point.action, true) };
  } catch (_) {
    // Fail closed on malformed dimensions. Preserve ordinary movement and notes.
    return point;
  }
}
