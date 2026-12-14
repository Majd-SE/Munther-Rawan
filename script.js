(() => {
  const $ = (selector) => document.querySelector(selector);
  const body = document.body, intro = $('#intro');
  const introVideo = intro.querySelector('video');
  const weddingMusic = $('#weddingMusic');
  const musicToggle = $('#musicToggle');
  const musicLabel = $('#musicLabel');
  const musicGlyph = $('#musicGlyph');

  function syncMusicButton() {
    const playing = !weddingMusic.paused;
    musicLabel.textContent = playing ? 'إيقاف الأغنية' : 'تشغيل الأغنية';
    musicGlyph.textContent = playing ? 'Ⅱ' : '▶';
    musicToggle.setAttribute('aria-label', playing ? 'إيقاف الأغنية' : 'تشغيل الأغنية');
    musicToggle.setAttribute('aria-pressed', String(playing));
  }
  musicToggle.addEventListener('click', () => {
    if (weddingMusic.paused) weddingMusic.play().catch(syncMusicButton);
    else weddingMusic.pause();
  });
  weddingMusic.addEventListener('play', syncMusicButton);
  weddingMusic.addEventListener('pause', syncMusicButton);

  function startReveal() {
    const items = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) { items.forEach((item) => item.classList.add('in')); return; }
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add('in'); observer.unobserve(entry.target); }
    }), { threshold: 0.12 });
    items.forEach((item) => observer.observe(item));
  }
  function startAutoScroll() {
    let frame = 0;
    let previousTime = 0;
    let cancelled = false;
    let pendingPixels = 0;
    const speed = 140; // pixels per second
    const stopEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    const stop = () => {
      if (cancelled) return;
      cancelled = true;
      window.clearTimeout(delayTimer);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      document.documentElement.classList.remove('auto-scrolling');
      stopEvents.forEach((type) => window.removeEventListener(type, stop));
    };
    const step = (time) => {
      if (!previousTime) previousTime = time;
      const elapsed = Math.min(time - previousTime, 50);
      previousTime = time;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (window.scrollY >= maxScroll - 1) {
        stop();
        return;
      }
      pendingPixels += speed * elapsed / 1000;
      const wholePixels = Math.floor(pendingPixels);
      if (wholePixels > 0) {
        window.scrollBy(0, wholePixels);
        pendingPixels -= wholePixels;
      }
      frame = requestAnimationFrame(step);
    };

    const begin = () => {
      if (cancelled) return;
      document.documentElement.classList.add('auto-scrolling');
      frame = requestAnimationFrame(step);
    };
    const delayTimer = window.setTimeout(begin, 2500);
    stopEvents.forEach((type) => window.addEventListener(type, stop, { passive: true }));
  }
  function openInvitation() {
    if (intro.classList.contains('opening') || intro.classList.contains('done')) return;
    intro.classList.add('opening');
    weddingMusic.play().catch(syncMusicButton);

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(fallbackTimer);
      intro.classList.add('done');
      document.querySelector('meta[name="theme-color"]').content = '#f3ead9';
      body.classList.remove('locked');
      window.scrollTo(0, 0);
      startReveal();

      let introRemoved = false;
      let removeTimer;
      const removeIntro = () => {
        if (introRemoved) return;
        introRemoved = true;
        window.clearTimeout(removeTimer);
        intro.removeEventListener('transitionend', onFadeOut);
        intro.remove();
        startAutoScroll();
      };
      const onFadeOut = (event) => {
        if (event.target === intro && event.propertyName === 'opacity') removeIntro();
      };
      intro.addEventListener('transitionend', onFadeOut);
      removeTimer = window.setTimeout(removeIntro, 1500);
    };

    const fallbackTimer = window.setTimeout(finish, 7000);
    if (introVideo) {
      introVideo.addEventListener('ended', finish, { once: true });
      introVideo.play().catch(finish);
    } else {
      finish();
    }
  }
  intro.addEventListener('click', openInvitation);
  const countdown = $('.count');
  const target = new Date('2026-12-26T17:00:00+03:00').getTime();
  const western = (value) => String(value).padStart(2, '0');
  const updateNumber = (selector, value) => {
    const element = $(selector), formatted = western(value);
    if (element.textContent !== formatted) {
      element.textContent = formatted;
      element.classList.remove('pop');
      void element.offsetWidth;
      element.classList.add('pop');
    }
  };
  function tick() {
    const difference = target - Date.now();
    if (difference <= 0) {
      window.clearInterval(timer);
      countdown.innerHTML = '<p class="done-msg">حان موعد فرحتنا</p>';
      return;
    }
    updateNumber('#d', Math.floor(difference / 86400000));
    updateNumber('#h', Math.floor(difference / 3600000) % 24);
    updateNumber('#m', Math.floor(difference / 60000) % 60);
    updateNumber('#s', Math.floor(difference / 1000) % 60);
  }
  const timer = window.setInterval(tick, 1000);
  tick();

  const calendarSection = $('#save');
  const googleCalendar = $('#gcal');
  const calendarDownload = $('#ics');
  if (calendarSection && googleCalendar && calendarDownload) {
    const { title, start, end, place } = calendarSection.dataset;
    const toUtcDate = (value) => {
      const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?$/.exec(value || '');
      if (!match) return null;
      const [, year, month, day, hour, minute, second = '00'] = match;
      return new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}+03:00`);
    };
    const startDate = toUtcDate(start);
    const endDate = toUtcDate(end);
    if (startDate && endDate) {
      const googleDates = (date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
      const params = new URLSearchParams({
        action: 'TEMPLATE',
        text: title || 'موعد الزفاف',
        dates: `${googleDates(startDate)}/${googleDates(endDate)}`,
        location: place || ''
      });
      googleCalendar.href = `https://calendar.google.com/calendar/render?${params.toString()}`;

      const escapeIcs = (value = '') => value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
      const icsDate = (date) => googleDates(date);
      calendarDownload.addEventListener('click', () => {
        const lines = [
          'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wedding Invitation//AR',
          'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
          `DTSTART:${icsDate(startDate)}`, `DTEND:${icsDate(endDate)}`,
          `SUMMARY:${escapeIcs(title || 'موعد الزفاف')}`, `LOCATION:${escapeIcs(place)}`,
          'END:VEVENT', 'END:VCALENDAR'
        ];
        const file = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'munther-rawan-wedding.ics';
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
    } else {
      googleCalendar.removeAttribute('href');
      calendarDownload.disabled = true;
    }
  }

  const canvas = $('#scratchCanvas'), box = $('#scratchBox');
  const context = canvas?.getContext('2d', { willReadFrequently: true });
  if (!canvas || !box || !context) return;
  let scratching = false, checks = 0;
  function paintScratchSurface() {
    const bounds = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(bounds.width * ratio));
    canvas.height = Math.max(1, Math.round(bounds.height * ratio));
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.globalCompositeOperation = 'source-over';
    const gradient = context.createLinearGradient(0, 0, bounds.width, bounds.height);
    gradient.addColorStop(0, '#f4ead7');
    gradient.addColorStop(.48, '#dfcca9');
    gradient.addColorStop(1, '#f6eddf');
    context.fillStyle = gradient;
    context.fillRect(0, 0, bounds.width, bounds.height);
    context.strokeStyle = 'rgba(152,115,64,.52)';
    context.lineWidth = 1;
    context.strokeRect(9, 9, bounds.width - 18, bounds.height - 18);
    context.fillStyle = '#6d5836';
    context.font = '500 17px Tajawal, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.direction = 'rtl';
    context.fillText('امسح هنا ✦', bounds.width / 2, bounds.height / 2);
  }
  function scratchCoverage() {
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let erased = 0, sampled = 0;
    for (let i = 3; i < pixels.length; i += 4 * 32) {
      sampled++;
      if (pixels[i] < 20) erased++;
    }
    return sampled ? erased / sampled : 0;
  }
  function revealScratch() {
    if (box.classList.contains('cleared') || scratchCoverage() <= .38) return;
    box.classList.add('cleared');
    canvas.classList.add('gone');
    canvas.setAttribute('aria-label', 'ظهرت تفاصيل موعد العرس');
  }
  function scratch(event) {
    if (!scratching || box.classList.contains('cleared')) return;
    const bounds = canvas.getBoundingClientRect();
    context.globalCompositeOperation = 'destination-out';
    context.beginPath();
    context.arc(event.clientX - bounds.left, event.clientY - bounds.top, 23, 0, Math.PI * 2);
    context.fill();
    if (++checks % 10 === 0) revealScratch();
  }
  canvas.addEventListener('pointerdown', (event) => {
    scratching = true;
    canvas.setPointerCapture(event.pointerId);
    scratch(event);
  });
  canvas.addEventListener('pointermove', scratch);
  canvas.addEventListener('pointerup', () => {
    scratching = false;
    revealScratch();
  });
  ['pointercancel', 'lostpointercapture'].forEach((type) =>
    canvas.addEventListener(type, () => { scratching = false; })
  );
  window.addEventListener('resize', () => {
    if (!box.classList.contains('cleared')) paintScratchSurface();
  });
  if ('fonts' in document) document.fonts.ready.then(paintScratchSurface);
  paintScratchSurface();

  const rsvpForm = $('#rsvpForm');
  const replyStatus = $('#replyStatus');
  rsvpForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submitter = event.submitter;
    const buttons = rsvpForm.querySelectorAll('button[type="submit"]');
    const formData = new FormData(rsvpForm);
    const payload = {
      name: String(formData.get('name') || 'أحد ضيوف الدعوة').trim(),
      guests: Number(formData.get('guests') || 1),
      message: String(formData.get('message') || $('#guestMessage')?.value || '').trim(),
      action: submitter?.value || 'attend'
    };
    buttons.forEach((button) => { button.disabled = true; });
    replyStatus.textContent = 'جارٍ إرسال رسالتكم...';
    try {
      const response = await fetch(window.RSVP_API_URL || '/api/rsvp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'تعذّر الإرسال، حاولوا مرة ثانية.');
      replyStatus.textContent = 'وصلت رسالتكم للعرسان، شكرًا لكم 🤍';
      rsvpForm.reset();
    } catch (error) {
      replyStatus.textContent = error.message || 'تعذّر الإرسال. تأكدوا من الاتصال وحاولوا مرة ثانية.';
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }
  });

  const sparkleLayer = $('#sparkles');
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fallingStarLayer = $('#snow');
  if (fallingStarLayer && !prefersReducedMotion) {
    const fallingStars = ['✦', '✧', '⋆'];
    for (let i = 0; i < 14; i++) {
      const star = document.createElement('span');
      star.className = 'falling-star';
      star.textContent = fallingStars[Math.floor(Math.random() * fallingStars.length)];
      star.style.left = `${Math.random() * 100}%`;
      star.style.setProperty('--star-size', `${6 + Math.random() * 6}px`);
      star.style.setProperty('--star-opacity', `${.22 + Math.random() * .22}`);
      star.style.setProperty('--fall-duration', `${12 + Math.random() * 12}s`);
      star.style.setProperty('--fall-delay', `${-Math.random() * 24}s`);
      star.style.setProperty('--dx', `${Math.random() * 50 - 25}px`);
      fallingStarLayer.appendChild(star);
    }
  }
  if (sparkleLayer) {
    const starGlyphs = ['✦', '✧', '✦', '⋆'];
    for (let i = 0; i < 40; i++) {
      const star = document.createElement('span');
      star.className = 'sparkle';
      star.textContent = starGlyphs[i % starGlyphs.length];
      star.style.left = `${5 + Math.random() * 90}%`;
      star.style.top = `${Math.random() * 100}%`;
      star.style.setProperty('--size', `${10 + Math.random() * 12}px`);
      star.style.setProperty('--duration', `${4 + Math.random() * 5}s`);
      star.style.setProperty('--delay', `${-Math.random() * 8}s`);
      star.style.setProperty('--drift', `${Math.random() * 20 - 10}px`);
      if (prefersReducedMotion) star.style.animation = 'none';
      sparkleLayer.appendChild(star);
    }

    document.querySelectorAll('.arch').forEach((card) => {
      for (let i = 0; i < 3; i++) {
        const star = document.createElement('span');
        star.className = 'sparkle card-sparkle';
        star.textContent = starGlyphs[Math.floor(Math.random() * starGlyphs.length)];
        star.style.left = `${Math.random() < .5 ? 7 + Math.random() * 10 : 83 + Math.random() * 10}%`;
        star.style.top = `${12 + Math.random() * 76}%`;
        star.style.setProperty('--size', `${9 + Math.random() * 8}px`);
        star.style.setProperty('--duration', `${4 + Math.random() * 5}s`);
        star.style.setProperty('--delay', `${-Math.random() * 8}s`);
        star.style.setProperty('--drift', `${Math.random() * 14 - 7}px`);
        if (prefersReducedMotion) star.style.animation = 'none';
        card.appendChild(star);
      }
    });
  }
})();








