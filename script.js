// ── Niveles ──────────────────────────────────────────────────────────
const NIVELES = {
  1: { emojis: ['🐶','🐱','🐸','🐼','🦁','🐯','🦊','🐨'], nombre: 'Fácil' },
  2: { emojis: ['🐶','🐱','🐸','🐼','🦁','🐯','🦊','🐨','🐧','🦄','🐙','🦋'], nombre: 'Medio' },
  3: { emojis: ['🐶','🐱','🐸','🐼','🦁','🐯','🦊','🐨','🐧','🦄','🐙','🦋','🐬','🦒','🦜','🐘'], nombre: 'Difícil' }
};

// ── Configuración del jugador ─────────────────────────────────────────
let cfg = { nivel: 1, tiempoLimite: 0, sonido: true };

// ── Estado del juego ─────────────────────────────────────────────────
let est = {
  voltedas: [], encontradas: 0, intentos: 0,
  bloqueado: false, intervalId: null,
  segundos: 0, countdown: 0
};

// ── Audio (Web Audio API — sin archivos externos) ─────────────────────
let actx = null;
function ctx() {
  if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
  return actx;
}
function beep(freq, dur, tipo, vol) {
  if (!cfg.sonido) return;
  try {
    const c = ctx(), o = c.createOscillator(), g = c.createGain();
    o.connect(g); g.connect(c.destination);
    o.type = tipo || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || .3, c.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, c.currentTime + dur);
    o.start(c.currentTime); o.stop(c.currentTime + dur);
  } catch(e) {}
}
const sfx = {
  voltear:  () => beep(520, .08, 'sine', .22),
  pareja:   () => { beep(523,.1,'sine',.3); setTimeout(()=>beep(659,.1,'sine',.3),110); setTimeout(()=>beep(784,.2,'sine',.3),220); },
  error:    () => beep(220, .25, 'square', .18),
  victoria: () => [523,587,659,784,880].forEach((f,i)=>setTimeout(()=>beep(f,.18,'sine',.32),i*130)),
  derrota:  () => [440,370,311].forEach((f,i)=>setTimeout(()=>beep(f,.22,'triangle',.28),i*150)),
  tick:     () => beep(880, .05, 'sine', .13),
  inicio:   () => [392,523,659].forEach((f,i)=>setTimeout(()=>beep(f,.12,'sine',.26),i*100))
};

// ── DOM ───────────────────────────────────────────────────────────────
const pInicio     = document.getElementById('p-inicio');
const pJuego      = document.getElementById('p-juego');
const tablero     = document.getElementById('tablero');
const elInt       = document.getElementById('intentos');
const elPar       = document.getElementById('parejas');
const elTd        = document.getElementById('t-display');
const elTl        = document.getElementById('t-label');
const elVic       = document.getElementById('victoria');
const elVEmoji    = document.getElementById('v-emoji');
const elVTit      = document.getElementById('v-titulo');
const elVMsg      = document.getElementById('v-msg');
const barraWrap   = document.getElementById('barra-wrap');
const barra       = document.getElementById('barra');
const selTiempo   = document.getElementById('sel-tiempo');
const chkSonido   = document.getElementById('chk-sonido');
const btnJugar    = document.getElementById('btn-jugar');
const btnVolver   = document.getElementById('btn-volver');
const btnMute     = document.getElementById('btn-mute');
const btnNueva    = document.getElementById('btn-nueva');
const btnReinicia = document.getElementById('btn-reiniciar');
const btnIrInicio = document.getElementById('btn-ir-inicio');
const btsNI       = document.querySelectorAll('.btn-ni');
const btsNJ       = document.querySelectorAll('.btn-nj');

// ── Navegación ────────────────────────────────────────────────────────
function verInicio() {
  detenerTimer();
  pInicio.classList.remove('oculto');
  pJuego.classList.add('oculto');
}
function verJuego() {
  pInicio.classList.add('oculto');
  pJuego.classList.remove('oculto');
}

// ── Pantalla de inicio: eventos ───────────────────────────────────────
btsNI.forEach(b => b.addEventListener('click', () => {
  btsNI.forEach(x => x.classList.remove('activo'));
  b.classList.add('activo');
  cfg.nivel = +b.dataset.nivel;
  sincNivel();
}));

btnJugar.addEventListener('click', () => {
  cfg.tiempoLimite = +selTiempo.value;
  cfg.sonido = chkSonido.checked;
  actualizarMute();
  sfx.inicio();
  verJuego();
  iniciarJuego();
});

// ── Nivel dentro del juego ────────────────────────────────────────────
btsNJ.forEach(b => b.addEventListener('click', () => {
  btsNJ.forEach(x => x.classList.remove('activo'));
  b.classList.add('activo');
  cfg.nivel = +b.dataset.nivel;
  sincNivel();
  iniciarJuego();
}));

function sincNivel() {
  btsNI.forEach(b => b.classList.toggle('activo', +b.dataset.nivel === cfg.nivel));
  btsNJ.forEach(b => b.classList.toggle('activo', +b.dataset.nivel === cfg.nivel));
}

// ── Mute ──────────────────────────────────────────────────────────────
function actualizarMute() {
  btnMute.textContent = cfg.sonido ? '🔊' : '🔇';
  btnMute.classList.toggle('muted', !cfg.sonido);
  chkSonido.checked = cfg.sonido;
}
btnMute.addEventListener('click', () => { cfg.sonido = !cfg.sonido; actualizarMute(); });

// ── Timer ─────────────────────────────────────────────────────────────
function detenerTimer() {
  if (est.intervalId) { clearInterval(est.intervalId); est.intervalId = null; }
}

function fmt(s) {
  const m = Math.floor(s/60), r = s%60;
  return m > 0 ? `${m}:${String(r).padStart(2,'0')}` : `${s}s`;
}

function iniciarTimer() {
  detenerTimer();
  est.segundos = 0;
  est.countdown = cfg.tiempoLimite;
  const conLimite = cfg.tiempoLimite > 0;

  if (conLimite) {
    barraWrap.classList.remove('oculto');
    barra.style.width = '100%';
    barra.classList.remove('urgente');
    elTl.textContent = 'Restante';
    elTd.textContent = fmt(est.countdown);
    elTd.classList.remove('urgente');
  } else {
    barraWrap.classList.add('oculto');
    elTl.textContent = 'Tiempo';
    elTd.textContent = '0s';
    elTd.classList.remove('urgente');
  }

  est.intervalId = setInterval(() => {
    if (conLimite) {
      est.countdown--;
      est.segundos++;
      const pct = (est.countdown / cfg.tiempoLimite) * 100;
      barra.style.width = pct + '%';
      const urg = est.countdown <= 10;
      barra.classList.toggle('urgente', urg);
      elTd.classList.toggle('urgente', urg);
      elTd.textContent = fmt(est.countdown);
      if (urg && est.countdown > 0) sfx.tick();
      if (est.countdown <= 0) { detenerTimer(); mostrarDerrota(); }
    } else {
      est.segundos++;
      elTd.textContent = fmt(est.segundos);
    }
  }, 1000);
}

// ── Iniciar juego ─────────────────────────────────────────────────────
function iniciarJuego() {
  const config = NIVELES[cfg.nivel];
  const pares  = mezclar([...config.emojis, ...config.emojis]);
  est.voltedas = []; est.encontradas = 0; est.intentos = 0; est.bloqueado = false;
  elVic.classList.add('oculto');
  tablero.innerHTML = '';
  pares.forEach((e, i) => tablero.appendChild(crearTarjeta(e, i)));
  marcador();
  iniciarTimer();
}

function mezclar(a) {
  for (let i = a.length-1; i > 0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [a[i],a[j]] = [a[j],a[i]];
  }
  return a;
}

// ── Tarjeta ───────────────────────────────────────────────────────────
function crearTarjeta(emoji, idx) {
  const t = document.createElement('div');
  t.className = 'tarjeta';
  t.setAttribute('role','button');
  t.setAttribute('tabindex','0');
  t.setAttribute('aria-label',`Tarjeta ${idx+1}`);
  t.dataset.emoji = emoji;
  t.innerHTML = `<div class="tarjeta-i"><div class="cara-a"></div><div class="cara-f">${emoji}</div></div>`;
  t.addEventListener('click', () => voltear(t));
  t.addEventListener('keydown', e => { if (e.key==='Enter'||e.key===' ') voltear(t); });
  return t;
}

// ── Lógica ────────────────────────────────────────────────────────────
function voltear(t) {
  if (est.bloqueado || t.classList.contains('vol') || t.classList.contains('ok')) return;
  sfx.voltear();
  t.classList.add('vol');
  est.voltedas.push(t);
  if (est.voltedas.length === 2) {
    est.bloqueado = true;
    est.intentos++;
    marcador();
    verificar();
  }
}

function verificar() {
  const [a,b] = est.voltedas;
  if (a.dataset.emoji === b.dataset.emoji) {
    setTimeout(() => {
      sfx.pareja();
      a.classList.add('ok'); b.classList.add('ok');
      a.classList.remove('vol'); b.classList.remove('vol');
      est.encontradas++;
      est.voltedas = []; est.bloqueado = false;
      marcador();
      if (est.encontradas === NIVELES[cfg.nivel].emojis.length) {
        detenerTimer();
        setTimeout(mostrarVictoria, 300);
      }
    }, 300);
  } else {
    sfx.error();
    a.classList.add('err'); b.classList.add('err');
    setTimeout(() => {
      a.classList.remove('vol','err');
      b.classList.remove('vol','err');
      est.voltedas = []; est.bloqueado = false;
    }, 900);
  }
}

function marcador() {
  elInt.textContent = est.intentos;
  elPar.textContent = est.encontradas;
}

// ── Victoria / Derrota ────────────────────────────────────────────────
function estrellas(intentos, pares) {
  const r = intentos/pares;
  return r<=1.3 ? '⭐⭐⭐ ¡Excelente!' : r<=2.0 ? '⭐⭐ ¡Muy bien!' : '⭐ ¡Sigue practicando!';
}

function mostrarVictoria() {
  sfx.victoria();
  const n = NIVELES[cfg.nivel].nombre;
  const t = cfg.tiempoLimite > 0 ? `Tiempo restante: ${fmt(est.countdown)}` : `Tiempo: ${fmt(est.segundos)}`;
  elVEmoji.textContent = '🎉';
  elVTit.textContent   = '¡Lo lograste!';
  elVMsg.textContent   = `${n} · ${est.intentos} intentos · ${t} · ${estrellas(est.intentos, NIVELES[cfg.nivel].emojis.length)}`;
  elVic.classList.remove('oculto');
}

function mostrarDerrota() {
  sfx.derrota();
  elVEmoji.textContent = '⏰';
  elVTit.textContent   = '¡Se acabó el tiempo!';
  elVMsg.textContent   = `Encontraste ${est.encontradas} de ${NIVELES[cfg.nivel].emojis.length} parejas en ${est.intentos} intentos.`;
  elVic.classList.remove('oculto');
}

// ── Botones ───────────────────────────────────────────────────────────
btnVolver.addEventListener('click', verInicio);
btnNueva.addEventListener('click', () => { elVic.classList.add('oculto'); iniciarJuego(); });
btnReinicia.addEventListener('click', () => { elVic.classList.add('oculto'); iniciarJuego(); });
btnIrInicio.addEventListener('click', verInicio);
