const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 3000);
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const allowedRsvpOrigins = new Set([
  'https://maid-se.github.io',
  'https://munther-rawan.onrender.com',
  'http://localhost:3000',
  'http://127.0.0.1:3000'
]);
const allowedFiles = new Set(['index.html', 'Style.css', 'script.js', 'rsvp-config.js', 'assets/share-card.jpeg', 'assets/bismillah.png', 'assets/blessing.png', 'assets/card-background.jpg', 'assets/card-background-wide.png', 'assets/card-background-detail.png', 'assets/lionsys-reqa.ttf', 'assets/sakkal-kitab-regular.ttf', 'assets/vinyl-record.jfif', 'assets/intro.mp4', 'assets/a-thousand-years.mp3', 'assets/monogram-gold.svg', 'assets/rose-corners.svg', 'assets/jasmine-corners.svg', 'assets/olive-corners.svg', 'assets/lavender-corners.svg', 'assets/cherry-corners.svg', 'assets/orange-blossom-corners.svg', 'assets/camellia-corners.svg', 'assets/flowers/rose-horizontal.png', 'assets/flowers/white-cascade.png', 'assets/flowers/rose-cluster.png', 'assets/flowers/garden-corner.png', 'assets/flowers/single-rose.png', 'assets/flowers/white-bouquet.png', 'assets/flowers/round-bouquet.png']);
const rateLimits = new Map();
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 8;

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.ttf': 'font/ttf',
  '.jpeg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

function reply(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(payload));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 16_384) {
        reject(new Error('body-too-large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(body || '{}')); }
      catch { reject(new Error('invalid-json')); }
    });
    req.on('error', reject);
  });
}

function allowedByRateLimit(ip) {
  const now = Date.now();
  const current = rateLimits.get(ip);
  if (!current || now - current.start >= RATE_WINDOW_MS) {
    rateLimits.set(ip, { start: now, count: 1 });
    return true;
  }
  current.count += 1;
  return current.count <= RATE_LIMIT;
}

function clean(value, maxLength) {
  return String(value || '').trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, maxLength);
}

async function checkTelegramSetup() {
  if (!BOT_TOKEN || !CHAT_ID) {
    console.log('Telegram setup is missing a bot token or chat ID.');
    return;
  }

  try {
    const botResponse = await fetch('https://api.telegram.org/bot' + BOT_TOKEN + '/getMe');
    const botResult = await botResponse.json();
    if (!botResponse.ok || !botResult.ok) {
      console.error('Telegram rejected the configured bot token.');
      return;
    }

    const chatUrl = 'https://api.telegram.org/bot' + BOT_TOKEN + '/getChat?chat_id=' + encodeURIComponent(CHAT_ID);
    const chatResponse = await fetch(chatUrl);
    const chatResult = await chatResponse.json();
    if (!chatResponse.ok || !chatResult.ok) {
      console.error('Telegram bot is valid, but it cannot access the configured chat. Add the bot to the chat and start it if this is a private chat.');
      return;
    }

    const memberParams = new URLSearchParams({ chat_id: CHAT_ID, user_id: String(botResult.result.id) });
    const memberResponse = await fetch('https://api.telegram.org/bot' + BOT_TOKEN + '/getChatMember?' + memberParams.toString());
    const memberResult = await memberResponse.json();
    if (!memberResponse.ok || !memberResult.ok) {
      console.error('Telegram chat is accessible, but bot membership could not be verified:', memberResult.description || memberResponse.status);
      return;
    }

    const member = memberResult.result;
    if (member.status === 'left' || member.status === 'kicked') {
      console.error('Telegram bot is not a member of the configured chat. Add it to the group or start it in a private chat.');
      return;
    }
    if (member.status === 'restricted' && member.can_send_messages === false) {
      console.error('Telegram bot is restricted from sending messages in the configured chat.');
      return;
    }
    if (chatResult.result.type === 'channel' && !['creator', 'administrator'].includes(member.status)) {
      console.error('Telegram bot must be an administrator to post in the configured channel.');
      return;
    }

    console.log('Telegram setup is ready for @' + botResult.result.username + '.');
  } catch (error) {
    console.error('Could not reach Telegram to verify bot setup:', error.message);
  }
}

async function sendRsvp(req, res) {
  if (!BOT_TOKEN || !CHAT_ID) {
    return reply(res, 503, { error: 'إعداد بوت تليجرام غير مكتمل بعد.' });
  }

  const ip = req.socket.remoteAddress || 'unknown';
  if (!allowedByRateLimit(ip)) {
    return reply(res, 429, { error: 'وصلتنا محاولات كثيرة. جرّبوا بعد دقيقة.' });
  }

  let data;
  try { data = await readJson(req); }
  catch (error) {
    const status = error.message === 'body-too-large' ? 413 : 400;
    return reply(res, status, { error: 'تعذّر قراءة البيانات. حاولوا مرة ثانية.' });
  }

  const message = clean(data.message, 700);
  const name = clean(data.name, 100) || 'أحد ضيوف الدعوة';
  const action = ['attend', 'decline', 'message'].includes(data.action) ? data.action : '';

  if (!action) {
    return reply(res, 400, { error: 'تعذّر تحديد نوع الرسالة.' });
  }

  const labels = {
    attend: '✅ تأكيد حضور',
    decline: '❌ اعتذار عن الحضور',
    message: '💌 رسالة للعرسان'
  };
  const lines = [
    labels[action],
    'الاسم: ' + name,
    message ? 'الرسالة: ' + message : ''
  ].filter(Boolean);
  const text = lines.join('\n');

  try {
    const telegramResponse = await fetch('https://api.telegram.org/bot' + BOT_TOKEN + '/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: CHAT_ID, text })
    });
    const result = await telegramResponse.json();
    if (!telegramResponse.ok || !result.ok) {
      console.error('Telegram sendMessage failed:', result.error_code || telegramResponse.status, result.description || 'no description');
      return reply(res, 502, { error: 'ما قدرنا نوصل الرسالة لتليجرام. حاولوا بعد شوي.' });
    }
    return reply(res, 200, { ok: true });
  } catch (error) {
    console.error('Telegram request failed:', error.message);
    return reply(res, 502, { error: 'تعذّر الاتصال بتليجرام. حاولوا بعد شوي.' });
  }
}

function serveFile(req, res, pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); }
  catch { res.writeHead(400); return res.end('Bad request'); }
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  if (!allowedFiles.has(relative)) {
    res.writeHead(404);
    return res.end('Not found');
  }

  const filename = path.join(ROOT, relative);
  fs.readFile(filename, (error, contents) => {
    if (error) {
      res.writeHead(404);
      return res.end('Not found');
    }
    if (relative === 'index.html') {
      const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
      const protocol = forwardedProto === 'https' ? 'https' : (req.socket.encrypted ? 'https' : 'http');
      const host = String(req.headers.host || '').replace(/[^a-zA-Z0-9.:\-\[\]]/g, '');
      contents = Buffer.from(contents.toString('utf8').replaceAll('__PUBLIC_ORIGIN__', `${protocol}://${host}`));
    }
    res.writeHead(200, {
      'Content-Type': mimeTypes[path.extname(relative)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    });
    res.end(req.method === 'HEAD' ? undefined : contents);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/rsvp') {
    const origin = req.headers.origin;
    if (origin && !allowedRsvpOrigins.has(origin)) {
      return reply(res, 403, { error: 'هذا الموقع غير مخوّل بإرسال الرسائل.' });
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }
    if (req.method !== 'POST') return reply(res, 405, { error: 'طريقة الطلب غير مدعومة.' });
    return sendRsvp(req, res);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    return res.end('Method not allowed');
  }
  serveFile(req, res, url.pathname);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('Wedding invitation running on port ' + PORT);
  if (!BOT_TOKEN || !CHAT_ID) {
    console.log('Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to enable RSVP delivery.');
  } else {
    checkTelegramSetup();
  }
});




v
