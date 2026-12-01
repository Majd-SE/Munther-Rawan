/* مسح الصقيع: يستبدل كانفس المسح القديم بطبقة صقيع على زجاج شباك */
(function () {
  var old = document.getElementById('scratchCanvas');
  if (!old || !old.parentNode) return;

  var canvas = old.cloneNode(false);          /* النسخة الجديدة بدون أي مستمعات قديمة */
  canvas.classList.add('frost-ready');
  old.parentNode.replaceChild(canvas, old);

  var hint = document.getElementById('scratchInstruction');
  var ctx = canvas.getContext('2d', { willReadFrequently: true });
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var W = 0, H = 0, R = 24;
  var started = false, done = false, drawing = false, last = null, lastCheck = 0, brush = null;

  function makeBrush(r) {
    var s = Math.ceil(r * 2 * dpr);
    var b = document.createElement('canvas');
    b.width = b.height = s;
    var c = b.getContext('2d');
    var g = c.createRadialGradient(s / 2, s / 2, s * 0.12, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
    return b;
  }

  function fern(x, y, a, len, depth) {
    if (depth < 0 || len < 4) return;
    var x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    ctx.lineWidth = Math.max(0.6, depth * 0.55);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
    fern(x2, y2, a + 0.7, len * 0.6, depth - 1);
    fern(x2, y2, a - 0.7, len * 0.6, depth - 1);
    fern(x2, y2, a + (Math.random() - 0.5) * 0.3, len * 0.8, depth - 1);
  }

  function drawFrost() {
    var r = canvas.getBoundingClientRect();
    W = r.width; H = r.height;
    if (!W || !H) return;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';

    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#A3B3BF'); g.addColorStop(0.5, '#C9D1DB'); g.addColorStop(1, '#8EA1AE');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(246,248,251,.30)'; ctx.fillRect(0, 0, W, H);

    var n = Math.round(W * H / 22), i;
    for (i = 0; i < n; i++) {
      ctx.fillStyle = 'rgba(255,255,255,' + (0.06 + Math.random() * 0.3).toFixed(2) + ')';
      var s = 0.5 + Math.random() * 1.6;
      ctx.fillRect(Math.random() * W, Math.random() * H, s, s);
    }

    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineCap = 'round';
    for (i = 0; i < 18; i++) {
      var side = Math.random(), x, y, a;
      if (side < 0.4) { x = Math.random() * W; y = H; a = -Math.PI / 2 + (Math.random() - 0.5) * 0.8; }
      else if (side < 0.7) { x = 0; y = Math.random() * H; a = (Math.random() - 0.5) * 0.9; }
      else { x = W; y = Math.random() * H; a = Math.PI + (Math.random() - 0.5) * 0.9; }
      fern(x, y, a, 22 + Math.random() * 26, 3);
    }

    var v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.7);
    v.addColorStop(0, 'rgba(255,255,255,0)'); v.addColorStop(1, 'rgba(255,255,255,.5)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);

    R = Math.max(20, Math.min(W, H) * 0.09);
    brush = makeBrush(R);
  }

  function erase(x, y) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(brush, x - R, y - R, R * 2, R * 2);
  }

  function stroke(from, to) {
    var dx = to.x - from.x, dy = to.y - from.y;
    var dist = Math.sqrt(dx * dx + dy * dy), step = R * 0.35;
    var count = Math.max(1, Math.ceil(dist / step));
    for (var i = 1; i <= count; i++) erase(from.x + dx * i / count, from.y + dy * i / count);
  }

  function point(e) {
    var r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function clearedRatio() {
    var cols = 14, rows = 16, hit = 0;
    for (var i = 0; i < cols; i++) {
      for (var j = 0; j < rows; j++) {
        var px = Math.floor((i + 0.5) / cols * canvas.width);
        var py = Math.floor((j + 0.5) / rows * canvas.height);
        if (ctx.getImageData(px, py, 1, 1).data[3] < 40) hit++;
      }
    }
    return hit / (cols * rows);
  }

  function reveal() {
    if (done) return;
    done = true;
    canvas.classList.add('revealed');
    if (hint) hint.classList.add('hide');
    setTimeout(function () { canvas.style.display = 'none'; }, 1600);
    document.dispatchEvent(new CustomEvent('scratch:revealed'));
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (done || !brush) return;
    e.preventDefault();
    started = true; drawing = true;
    if (hint) hint.classList.add('hide');
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    last = point(e);
    erase(last.x, last.y);
  });

  canvas.addEventListener('pointermove', function (e) {
    if (!drawing || done) return;
    e.preventDefault();
    var p = point(e);
    stroke(last, p);
    last = p;
    var now = Date.now();
    if (now - lastCheck > 150) {
      lastCheck = now;
      if (clearedRatio() > 0.5) reveal();
    }
  });

  function stop() {
    if (!drawing) return;
    drawing = false;
    if (!done && clearedRatio() > 0.5) reveal();
  }
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);

  window.addEventListener('resize', function () { if (!started && !done) drawFrost(); });
  if (window.ResizeObserver) {
    new ResizeObserver(function () { if (!started && !done) drawFrost(); }).observe(canvas.parentNode);
  }
  drawFrost();
})();