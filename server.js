"use strict";
(() => {
  // config.json
  var config_default = {
    durationMs: 12e3,
    maxRange: 20,
    chatProximityRange: 20,
    maxLength: 160,
    rateLimitBurstCount: 6,
    rateLimitWindowMs: 1e4,
    rateLimitPenaltyMs: 15e3,
    trySuccessChance: 0.5
  };

  // src/shared/config.ts
  var DEFAULT_CONFIG = { ...config_default };
  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }
  function loadRuntimeConfig() {
    const base = { ...DEFAULT_CONFIG };
    const raw = LoadResourceFile(GetCurrentResourceName(), "config.json");
    if (!raw?.trim()) {
      return base;
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      console.warn("[su-chat] config.json is not valid JSON; using defaults.");
      return base;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      console.warn("[su-chat] config.json must be a JSON object; using defaults.");
      return base;
    }
    const o = parsed;
    if (typeof o.durationMs === "number" && Number.isFinite(o.durationMs)) {
      base.durationMs = clamp(Math.floor(o.durationMs), 0, 6e5);
    }
    if (typeof o.maxRange === "number" && Number.isFinite(o.maxRange)) {
      base.maxRange = clamp(o.maxRange, 0.5, 500);
    }
    if (typeof o.chatProximityRange === "number" && Number.isFinite(o.chatProximityRange)) {
      base.chatProximityRange = clamp(o.chatProximityRange, 0.5, 500);
    }
    if (typeof o.maxLength === "number" && Number.isFinite(o.maxLength)) {
      base.maxLength = clamp(Math.floor(o.maxLength), 1, 500);
    }
    if (typeof o.rateLimitBurstCount === "number" && Number.isFinite(o.rateLimitBurstCount)) {
      base.rateLimitBurstCount = clamp(Math.floor(o.rateLimitBurstCount), 1, 100);
    }
    if (typeof o.rateLimitWindowMs === "number" && Number.isFinite(o.rateLimitWindowMs)) {
      base.rateLimitWindowMs = clamp(Math.floor(o.rateLimitWindowMs), 1e3, 3e5);
    }
    if (typeof o.rateLimitPenaltyMs === "number" && Number.isFinite(o.rateLimitPenaltyMs)) {
      base.rateLimitPenaltyMs = clamp(Math.floor(o.rateLimitPenaltyMs), 0, 6e5);
    }
    if (typeof o.trySuccessChance === "number" && Number.isFinite(o.trySuccessChance)) {
      base.trySuccessChance = clamp(o.trySuccessChance, 0, 1);
    }
    return base;
  }
  var CONFIG = loadRuntimeConfig();

  // src/shared/events.ts
  var EVENT_SHOW = "su-chat:show";

  // src/server/main.ts
  var LABEL = {
    ME: "(ME)",
    GME: "(GME)",
    MER: "(MER)",
    GOOC: "(GOOC)",
    OOC: "(OOC)",
    TRY: "(TRY)"
  };
  var COLOR_DEFAULT = [255, 255, 255];
  var COLOR_ERR = [255, 180, 100];
  var LABEL_CHAT_COLOR = {
    ME: "^#2798F5",
    GME: "^#B28AEB",
    MER: "^1",
    GOOC: "^#2E2E2E",
    OOC: "^#C8C8C8",
    TRY: "^#F54927"
  };
  var burstTimestamps = /* @__PURE__ */ new Map();
  var penaltyUntil = /* @__PURE__ */ new Map();
  function normalizeInput(raw) {
    return raw.replace(/\r\n|\r|\n/g, " ").replace(/\s+/g, " ").trim();
  }
  function vecDistSq(a, b) {
    const dx = a[0] - b[0];
    const dy = a[1] - b[1];
    const dz = a[2] - b[2];
    return dx * dx + dy * dy + dz * dz;
  }
  function coordsTuple(v) {
    if (Array.isArray(v)) {
      return [v[0], v[1], v[2]];
    }
    return [v.x, v.y, v.z];
  }
  function nowMs() {
    return GetGameTimer();
  }
  function parsePlayerSource(source) {
    if (source === 0) return null;
    const srcNum = typeof source === "string" ? parseInt(source, 10) : source;
    if (Number.isNaN(srcNum)) return null;
    return { srcNum, srcStr: String(source) };
  }
  function pruneBurst(srcNum) {
    const t = nowMs();
    const arr = burstTimestamps.get(srcNum) ?? [];
    const pruned = arr.filter((x) => t - x < CONFIG.rateLimitWindowMs);
    burstTimestamps.set(srcNum, pruned);
    return pruned;
  }
  function isPenalized(srcNum) {
    return nowMs() < (penaltyUntil.get(srcNum) ?? 0);
  }
  function assertRateAllowed(srcNum, source) {
    if (isPenalized(srcNum)) {
      return false;
    }
    const pruned = pruneBurst(srcNum);
    const maxAllowedBeforeTrip = Math.max(0, CONFIG.rateLimitBurstCount - 1);
    if (pruned.length >= maxAllowedBeforeTrip) {
      penaltyUntil.set(srcNum, nowMs() + CONFIG.rateLimitPenaltyMs);
      notifyRateLimited(source);
      return false;
    }
    return true;
  }
  function recordCommandUse(srcNum) {
    const pruned = pruneBurst(srcNum);
    pruned.push(nowMs());
    burstTimestamps.set(srcNum, pruned);
  }
  function notifyRateLimited(target) {
    const sec = Math.round(CONFIG.rateLimitPenaltyMs / 1e3);
    TriggerClientEvent("chat:addMessage", target, {
      color: [255, 100, 100],
      multiline: true,
      args: [
        "^1Rate limit^7",
        `You used commands too quickly. Wait ${sec} seconds before using /do, /me, /gme, /mer, /gooc, /ooc, or /try again.`
      ]
    });
  }
  function notifyCommandError(target, cmd, message) {
    TriggerClientEvent("chat:addMessage", target, {
      color: COLOR_ERR,
      multiline: true,
      args: [`^3${cmd}^7`, message]
    });
  }
  function formatRpPrefix(srcStr, srcNum) {
    const name = GetPlayerName(srcStr).trim() || "Unknown";
    return `[${srcNum}] [${name}]`;
  }
  function sendChatLine(targetIdStr, line, color = COLOR_DEFAULT) {
    TriggerClientEvent("chat:addMessage", targetIdStr, {
      color,
      multiline: true,
      args: [line]
    });
  }
  function forEachPlayerInRange(authorSrcStr, rangeM, fn) {
    const authorPed = GetPlayerPed(authorSrcStr);
    if (!authorPed || !DoesEntityExist(authorPed)) {
      return false;
    }
    const authorCoords = coordsTuple(GetEntityCoords(authorPed, false));
    const rangeSq = rangeM * rangeM;
    for (const idStr of getPlayers()) {
      const ped = GetPlayerPed(idStr);
      if (!ped || !DoesEntityExist(ped)) continue;
      const c = coordsTuple(GetEntityCoords(ped, false));
      if (vecDistSq(authorCoords, c) > rangeSq) continue;
      fn(idStr);
    }
    return true;
  }
  function registerChatCommand(name, label, options) {
    RegisterCommand(
      name,
      (source, args) => {
        const parsed = parsePlayerSource(source);
        if (!parsed) return;
        const { srcNum, srcStr } = parsed;
        const text = normalizeInput(args.join(" "));
        if (!text.length) {
          notifyCommandError(source, `/${name}`, `Usage: ^3/${name} ^7<text>`);
          return;
        }
        if (text.length > CONFIG.maxLength) {
          notifyCommandError(
            source,
            `/${name}`,
            `Line too long (max ${CONFIG.maxLength} characters).`
          );
          return;
        }
        if (!assertRateAllowed(srcNum, source)) {
          return;
        }
        const prefix = formatRpPrefix(srcStr, srcNum);
        const range = CONFIG.chatProximityRange;
        const paintedLabel = `${options.labelColor}${label}^7`;
        let line;
        if (options.tryRoll) {
          const ok = Math.random() < CONFIG.trySuccessChance;
          const suffix = ok ? "^2\u2014 Success" : "^1\u2014 Failure";
          line = `${paintedLabel} ${prefix} ${text} ${suffix}^7`;
        } else {
          line = `${paintedLabel} ${prefix} ${text}`;
        }
        if (options.global) {
          for (const idStr of getPlayers()) {
            sendChatLine(idStr, line, COLOR_DEFAULT);
          }
        } else {
          const ok = forEachPlayerInRange(srcStr, range, (idStr) => {
            sendChatLine(idStr, line, COLOR_DEFAULT);
          });
          if (!ok) {
            return;
          }
        }
        recordCommandUse(srcNum);
      },
      false
    );
  }
  registerChatCommand("me", LABEL.ME, { labelColor: LABEL_CHAT_COLOR.ME });
  registerChatCommand("gme", LABEL.GME, {
    labelColor: LABEL_CHAT_COLOR.GME,
    global: true
  });
  registerChatCommand("mer", LABEL.MER, { labelColor: LABEL_CHAT_COLOR.MER });
  registerChatCommand("gooc", LABEL.GOOC, {
    labelColor: LABEL_CHAT_COLOR.GOOC,
    global: true
  });
  registerChatCommand("ooc", LABEL.OOC, { labelColor: LABEL_CHAT_COLOR.OOC });
  registerChatCommand("try", LABEL.TRY, {
    labelColor: LABEL_CHAT_COLOR.TRY,
    tryRoll: true
  });
  RegisterCommand(
    "do",
    (source, args) => {
      const parsed = parsePlayerSource(source);
      if (!parsed) return;
      const { srcNum, srcStr } = parsed;
      const text = normalizeInput(args.join(" "));
      if (!text.length) {
        notifyCommandError(source, "/do", "Usage: ^3/do ^7<text>");
        return;
      }
      if (text.length > CONFIG.maxLength) {
        notifyCommandError(
          source,
          "/do",
          `Line too long (max ${CONFIG.maxLength} characters).`
        );
        return;
      }
      if (!assertRateAllowed(srcNum, source)) {
        return;
      }
      const authorPed = GetPlayerPed(srcStr);
      if (!authorPed || !DoesEntityExist(authorPed)) {
        return;
      }
      const authorCoords = coordsTuple(GetEntityCoords(authorPed, false));
      const rangeSq = CONFIG.maxRange * CONFIG.maxRange;
      const payload = {
        authorServerId: srcNum,
        text,
        durationMs: CONFIG.durationMs
      };
      for (const idStr of getPlayers()) {
        const ped = GetPlayerPed(idStr);
        if (!ped || !DoesEntityExist(ped)) continue;
        const c = coordsTuple(GetEntityCoords(ped, false));
        if (vecDistSq(authorCoords, c) > rangeSq) continue;
        TriggerClientEvent(EVENT_SHOW, idStr, payload);
      }
      recordCommandUse(srcNum);
    },
    false
  );
  AddEventHandler("chatMessage", () => {
    CancelEvent();
  });
})();
