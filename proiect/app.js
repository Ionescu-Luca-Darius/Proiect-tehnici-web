const ABNO_JSON = 'abnormalities.json';
const USERS_JSON = 'users.json';

function $(s){ return document.querySelector(s); }
function $all(s){ return Array.from(document.querySelectorAll(s)); }
function randInt(min,max){ return Math.floor(Math.random()*(max-min+1))+min; }
function randomColor(){ return `rgb(${randInt(0,255)}, ${randInt(0,255)}, ${randInt(0,255)})`; }

const state = { abnormalities: null, users: null };

async function loadJson(path){
  try {
    const r = await fetch(path, {cache: 'no-store'});
    if (!r.ok) throw new Error(r.statusText);
    return await r.json();
  } catch (e) {
    console.warn('Failed to load', path, e);
    return null;
  }
}

function wirePanel(){
  $('#panel-toggle').addEventListener('click', () => {
    const body = $('#panel-body');
    if (body.style.display === 'none'){ body.style.display = ''; $('#panel-toggle').textContent = '−'; }
    else { body.style.display = 'none'; $('#panel-toggle').textContent = '+'; }
  });

  $('#panel-login').addEventListener('click', onLogin);
  $('#panel-logout').addEventListener('click', () => { setSession(null); showMsg('Logged out'); });

  $('#panel-calc-go').addEventListener('click', onCalculate);

  $('#panel-randomize').addEventListener('click', () => { randomizeSite(); showMsg('Randomized'); });
  $('#panel-reset').addEventListener('click', () => { resetSiteStyles(); showMsg('Reset'); });

  const headerH1 = document.querySelector('header h1');
  if (headerH1) {
    headerH1.addEventListener('click', (e) => {
      e.stopPropagation();
      const cs = window.getComputedStyle(headerH1);
      showMsg('Header font-size: ' + cs.fontSize);
      headerH1.classList.add('simple-flash');
      setTimeout(() => headerH1.classList.remove('simple-flash'), 800);
    });
  }

  setInterval(() => {
    const el = $('#panel-clock');
    if (el) el.textContent = 'Clock: ' + new Date().toLocaleTimeString();
  }, 1000);

  wireImageDelegation();

  populateSelectors();
  updateAuthUI();
}

function showMsg(t){ const el = $('#panel-msg'); if (el) el.textContent = t; }
function setSession(u){ if (u) localStorage.setItem('lob_session', JSON.stringify(u)); else localStorage.removeItem('lob_session'); updateAuthUI(); }
function getSession(){ const raw = localStorage.getItem('lob_session'); return raw ? JSON.parse(raw) : null; }
function updateAuthUI(){
  const s = getSession();
  if (s){
    $('#panel-user').textContent = 'Signed in: ' + s.username;
    $('#panel-login').style.display = 'none';
    $('#panel-logout').style.display = '';
    $('#panel-username').style.display = 'none';
    $('#panel-password').style.display = 'none';
  } else {
    $('#panel-user').textContent = 'Not signed in';
    $('#panel-login').style.display = '';
    $('#panel-logout').style.display = 'none';
    $('#panel-username').style.display = '';
    $('#panel-password').style.display = '';
  }
}

async function onLogin(){
  const username = $('#panel-username').value.trim();
  const pwd = $('#panel-password').value;
  if (!/^[A-Za-z0-9_-]{3,20}$/.test(username)){ showMsg('Username: 3–20 alnum'); return; }
  if (!/^.{6,}$/.test(pwd)){ showMsg('Password min 6'); return; }
  if (!state.users) state.users = await loadJson(USERS_JSON);
  if (!state.users){ showMsg('Could not load users'); return; }
  const found = state.users.find(u => u.username === username && u.password === pwd);
  if (found){ setSession({ username: found.username }); showMsg('Logged in'); $('#panel-password').value = ''; }
  else showMsg('Bad credentials');
}

function levelDiffToMultiplier(n){
  if (n >= 4) return 0.4;
  if (n === 3) return 0.6;
  if (n === 2) return 0.7;
  if (n === 1) return 0.8;
  if (n === 0) return 1.0;
  if (n === -1) return 1.0;
  if (n === -2) return 1.2;
  if (n === -3) return 1.5;
  return 2.0;
}
const SUIT_RES_MAP = { absorb: -1.0, immune: 0.0, resistant: 0.3, endured: 0.7, normal: 1.0, weak: 1.5, vulnerable: 2.0 };

function populateSelectors(){
  const dmgSel = $('#panel-dmgtype');
  const attRisk = $('#panel-attrisk');
  const defRisk = $('#panel-defrisk');
  if (!dmgSel || !attRisk || !defRisk) return;
  dmgSel.innerHTML = '';
  attRisk.innerHTML = '';
  defRisk.innerHTML = '';

  const defaultTypes = ['pale','black','white','red'];
  const types = (state.abnormalities && state.abnormalities.damageTypes) ? state.abnormalities.damageTypes : defaultTypes;
  types.forEach(t => { const o = document.createElement('option'); o.value = t; o.textContent = t; dmgSel.appendChild(o); });

  const defaultRisks = { zayin:1.0, teth:1.05, he:1.12, waw:1.25, aleph:1.5 };
  const risks = (state.abnormalities && state.abnormalities.riskLevels) ? state.abnormalities.riskLevels : defaultRisks;
  Object.keys(risks).forEach(r => {
    const o1 = document.createElement('option'); o1.value = r; o1.textContent = r.toUpperCase() + ` (x${risks[r].mult || risks[r]})`; attRisk.appendChild(o1);
    const o2 = document.createElement('option'); o2.value = r; o2.textContent = r.toUpperCase(); defRisk.appendChild(o2);
  });
}

function onCalculate(){
  const baseStr = $('#panel-base').value.trim();
  if (!baseStr || isNaN(baseStr)){ showMsg('Enter base damage'); return; }
  const base = Number(baseStr);
  const dmgType = $('#panel-dmgtype').value;
  const attLevel = Math.max(1, Math.min(5, parseInt($('#panel-attlevel').value, 10) || 1));
  const attWeaponLevel = Math.max(1, Math.min(5, parseInt($('#panel-weaponlevel').value, 10) || 1));
  const defSuitLevel = Math.max(1, Math.min(5, parseInt($('#panel-suitlevel').value, 10) || 1));
  const attRisk = $('#panel-attrisk').value;
  const attRiskMult = (state.abnormalities && state.abnormalities.riskLevels && state.abnormalities.riskLevels[attRisk]) ? state.abnormalities.riskLevels[attRisk].mult : 1.0;
  const weaponLevelMult = levelDiffToMultiplier(attLevel - attWeaponLevel);
  const suitLevelMult = levelDiffToMultiplier(defSuitLevel - attLevel);
  const suitResKey = $('#panel-suitres').value;
  const suitResMult = SUIT_RES_MAP[suitResKey] !== undefined ? SUIT_RES_MAP[suitResKey] : 1.0;
  const final = Math.round(base * attRiskMult * weaponLevelMult * suitLevelMult * suitResMult);
  const resultText = `Result: ${final} (${dmgType}). Details → base ${base} × risk ${attRiskMult} × weaponMult ${weaponLevelMult} × suitLvMult ${suitLevelMult} × suitRes ${suitResMult}`;
  $('#panel-calc-result').textContent = resultText;
  showMsg('Calculated');
}

function randomizeSite(){
  const header = document.querySelector('header');
  if (header) header.style.background = `linear-gradient(90deg, ${randomColor()}, ${randomColor()})`;
  $all('nav a, .dropbtn').forEach(el => el.style.color = randomColor());
  $all('img.responsive').forEach(img => img.style.width = `${randInt(80, 300)}px`);
}
function resetSiteStyles(){
  const header = document.querySelector('header'); if (header) header.style.background = '';
  $all('nav a, .dropbtn').forEach(el => el.style.color = '');
  $all('img.responsive').forEach(img => img.style.width = '');
}

function normalizeKey(s){ if (!s) return ''; return s.toLowerCase().replace(/[^a-z0-9]/g, ''); }

function wireImageDelegation(){
  document.body.addEventListener('click', (e) => {
    const img = e.target.closest('img');
    if (!img) return;
    if (img.closest && img.closest('#panel')) return;

    e.stopPropagation();

    const dataKey = img.dataset ? normalizeKey(img.dataset.easter) : '';
    const srcKey = normalizeKey((img.getAttribute('src') || '').split('/').pop() || '');
    const altKey = normalizeKey(img.alt || '');
    const key = dataKey || srcKey || altKey;

    if (/dont|donttouch/.test(key)) {
      randomizeSite();
      img.classList.add('simple-highlight');
      setTimeout(() => img.classList.remove('simple-highlight'), 900);
      showMsg("Don't Touch Me: randomized");
      return;
    }
    if (/back|backward|clock/.test(key)) {
      toggleBackwardClock(img);
      return;
    }
    if (/bald|yourebald/.test(key)) {
      const imgs = $all('img.responsive');
      if (imgs.length) {
        const t = imgs[randInt(0, imgs.length - 1)];
        t.style.border = '3px dashed #ffaa55';
        setTimeout(() => t.style.border = '', 2000);
      }
      showMsg("Baldness spreads!");
      return;
    }

    img.style.transition = 'transform 250ms';
    img.style.transform = 'scale(1.12)';
    setTimeout(() => img.style.transform = '', 700);
  }, false);
}

let backwardClockEl = null;
let backwardClockInt = null;
function toggleBackwardClock(img){
  if (backwardClockEl){
    clearInterval(backwardClockInt);
    backwardClockEl.remove();
    backwardClockEl = null;
    backwardClockInt = null;
    showMsg('Backward Clock off');
    return;
  }
  backwardClockEl = document.createElement('div');
  backwardClockEl.style.cssText = 'position:fixed;left:12px;top:12px;background:#001a00;color:#fefca5;padding:8px;border-radius:6px;border:2px solid #13aa45;z-index:2147483646;font-family:monospace;';
  document.body.appendChild(backwardClockEl);
  backwardClockInt = setInterval(() => {
    const t = new Date().toLocaleTimeString();
    backwardClockEl.textContent = 'Time: ' + t.split('').reverse().join('');
  }, 1000);
  showMsg('Backward Clock on');
}

document.addEventListener('DOMContentLoaded', async () => {
  state.abnormalities = await loadJson(ABNO_JSON);
  state.users = await loadJson(USERS_JSON);

  wirePanel();
});