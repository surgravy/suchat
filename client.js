"use strict";
(() => {
  // src/shared/events.ts
  var EVENT_SHOW = "su-chat:show";

  // src/client/main.ts
  var SKEL_HEAD = 31086;
  var HEAD_TEXT_BASE_Z = 0.38;
  var STACK_Z_STEP = 0.12;
  var bubblesByAuthor = /* @__PURE__ */ new Map();
  function pushBubble(authorServerId, text, durationMs) {
    const list = bubblesByAuthor.get(authorServerId) ?? [];
    list.push({
      text,
      expiresAt: GetGameTimer() + durationMs
    });
    bubblesByAuthor.set(authorServerId, list);
  }
  function coordsTuple(v) {
    if (v !== null && typeof v === "object") {
      const o = v;
      if (typeof o.x === "number" && typeof o.y === "number" && typeof o.z === "number") {
        return [o.x, o.y, o.z];
      }
      const a = o[0];
      const b = o[1];
      const c = o[2];
      if (typeof a === "number" && typeof b === "number" && typeof c === "number") {
        return [a, b, c];
      }
    }
    return null;
  }
  function drawDoAt(x, y, z, text) {
    SetDrawOrigin(x, y, z, 0);
    SetTextScale(0.32, 0.32);
    SetTextFont(4);
    SetTextProportional(true);
    SetTextColour(255, 255, 255, 230);
    SetTextOutline();
    SetTextCentre(true);
    BeginTextCommandDisplayText("STRING");
    AddTextComponentSubstringKeyboardDisplay(text);
    EndTextCommandDisplayText(0, 0);
    ClearDrawOrigin();
  }
  onNet(EVENT_SHOW, (payload) => {
    pushBubble(payload.authorServerId, payload.text, payload.durationMs);
  });
  setTick(() => {
    const now = GetGameTimer();
    for (const [authorId, list] of bubblesByAuthor) {
      const kept = list.filter((b) => now < b.expiresAt);
      if (kept.length === 0) {
        bubblesByAuthor.delete(authorId);
      } else if (kept.length !== list.length) {
        bubblesByAuthor.set(authorId, kept);
      }
    }
    if (bubblesByAuthor.size === 0) return;
    for (const [authorServerId, list] of bubblesByAuthor) {
      const playerIdx = GetPlayerFromServerId(authorServerId);
      if (playerIdx === -1) continue;
      const ped = GetPlayerPed(playerIdx);
      if (!ped || !DoesEntityExist(ped)) continue;
      const head = coordsTuple(GetPedBoneCoords(ped, SKEL_HEAD, 0, 0, 0));
      if (!head) continue;
      let i = 0;
      for (const b of list) {
        const z = head[2] + HEAD_TEXT_BASE_Z + i * STACK_Z_STEP;
        drawDoAt(head[0], head[1], z, b.text);
        i += 1;
      }
    }
  });
})();
