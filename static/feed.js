(() => {
  const local = location.protocol === 'http:' && ['localhost','127.0.0.1'].includes(location.hostname);
  const url = local ? 'ws://' + location.hostname + ':8097' :
    (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  let socket, current, retry = 1000, pending = false, again = false;
  async function update() {
    if (pending) { again = true; return; }
    pending = true;
    try { await window.seatRefresh?.(); }
    catch (err) { console.warn(err); }
    finally { pending = false; if (again) { again = false; update(); } }
  }
  function subscribe() {
    const next = String(window.seatFeed?.() ?? '');
    if (socket?.readyState === 1 && next && next !== current) {
      current = next;
      socket.send(next);
    }
  }
  function connect() {
    socket = new WebSocket(url);
    socket.onopen = () => { retry = 1000; current = ''; subscribe(); };
    socket.onmessage = event => {
      if (event.data === String(window.seatFeed?.())) update();
    };
    socket.onclose = () => {
      setTimeout(connect, retry + Math.random()*500);
      retry = Math.min(30000,retry*2);
    };
  }
  setInterval(subscribe,500);
  setInterval(() => {
    if (!document.hidden && socket?.readyState !== 1 && window.seatFeed?.()) update();
  },7000);
  connect();
})();
