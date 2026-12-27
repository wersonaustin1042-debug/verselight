// Small client for the WebSocket server built into OBS (Tools > WebSocket Server Settings).
// obsLink({ password, port, onStatus(text, ok), onMessage(data) }) -> { overlay(state), broadcast(data), close() }
window.obsLink = function (opt) {
  "use strict";
  var ws = null, ready = false, closed = false, timer = null, n = 0;
  var url = "ws://127.0.0.1:" + (opt.port || 4455);
  async function hash(s) {
    var d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return btoa(String.fromCharCode.apply(null, new Uint8Array(d)));
  }
  function status(text, ok) { if (opt.onStatus) opt.onStatus(text, !!ok); }
  function open() {
    if (closed) return;
    status("Connecting to OBS\u2026");
    ws = new WebSocket(url);
    ws.onmessage = async function (e) {
      var m = JSON.parse(e.data);
      if (m.op === 0) {
        var id = { rpcVersion: 1, eventSubscriptions: 1 };
        var a = m.d.authentication;
        if (a) id.authentication = await hash((await hash((opt.password || "") + a.salt)) + a.challenge);
        ws.send(JSON.stringify({ op: 1, d: id }));
      } else if (m.op === 2) {
        ready = true; status("Connected to OBS", true); if (opt.onReady) opt.onReady();
      } else if (m.op === 5 && m.d.eventType === "CustomEvent") {
        var data = m.d.eventData;
        if (data && data.eventData) data = data.eventData;
        if (data && opt.onMessage) opt.onMessage(data);
      }
    };
    ws.onclose = function (e) {
      ready = false;
      if (closed) return;
      if (e.code === 4009) { status("Wrong OBS password. Check it and connect again."); return; }
      status("Not connected. Is OBS open with its WebSocket server turned on?");
      timer = setTimeout(open, 3000);
    };
  }
  function request(type, data) {
    if (ready && ws.readyState === 1) ws.send(JSON.stringify({ op: 6, d: { requestType: type, requestId: "vl" + (++n), requestData: data } }));
  }
  open();
  return {
    overlay: function (state) { request("CallVendorRequest", { vendorName: "obs-browser", requestType: "emit_event", requestData: { event_name: "verselight", event_data: state } }); },
    broadcast: function (data) { request("BroadcastCustomEvent", { eventData: data }); },
    close: function () { closed = true; clearTimeout(timer); if (ws) ws.close(); }
  };
};
