/**
 * A1 Swaara — 10-Band Graphic Equalizer & Sound Enhancement Studio
 */
(function () {
  'use strict';

  const BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const PRESETS = {
    flat: { name: 'Flat', values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], bass: 0 },
    bass: { name: 'Bass Boost', values: [8, 7, 5, 2, 0, 0, 0, 1, 2, 2], bass: 6 },
    vocal: { name: 'Vocal Boost', values: [-1, -1, 0, 2, 4, 5, 4, 2, 0, -1], bass: 0 },
    electronic: { name: 'Electronic', values: [6, 5, 2, 0, -1, 1, 3, 4, 5, 5], bass: 4 },
    rock: { name: 'Rock', values: [5, 4, 2, 0, -1, 0, 2, 4, 5, 5], bass: 3 },
    acoustic: { name: 'Acoustic', values: [4, 3, 2, 1, 2, 2, 3, 3, 2, 1], bass: 2 },
    classical: { name: 'Classical', values: [4, 3, 2, 2, -1, -1, 0, 2, 3, 3], bass: 1 },
  };

  const STORAGE_KEY = 'swaara_eq_v1';
  let state = {
    enabled: true,
    currentPreset: 'flat',
    values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bassBoost: 0,
    preamp: 0,
  };

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        state = { ...state, ...JSON.parse(saved) };
      }
    } catch (e) {}
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function formatHz(freq) {
    return freq >= 1000 ? `${freq / 1000}k` : `${freq}`;
  }

  function injectEqModal() {
    if (document.getElementById('eqModal')) return;

    const modal = document.createElement('div');
    modal.id = 'eqModal';
    modal.className = 'eq-modal';
    modal.innerHTML = `
      <div class="eq-backdrop" id="eqBackdrop"></div>
      <div class="eq-dialog">
        <div class="eq-head">
          <div style="display:flex;align-items:center;gap:10px;">
            <svg style="width:20px;height:20px;color:#FA243C;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>
            <h2 style="margin:0;font-size:17px;font-weight:700;">Sound Studio &amp; 10-Band EQ</h2>
          </div>
          <button class="eq-close-btn" id="eqCloseBtn">&times;</button>
        </div>

        <div class="eq-presets-row" id="eqPresetsRow">
          ${Object.entries(PRESETS)
            .map(([k, p]) => `<button class="eq-preset-chip ${state.currentPreset === k ? 'is-active' : ''}" data-preset="${k}">${p.name}</button>`)
            .join('')}
        </div>

        <div class="eq-sliders-stage">
          ${BANDS.map(
            (freq, i) => `
            <div class="eq-slider-col">
              <span class="eq-slider-val" id="eqVal_${i}">${state.values[i] > 0 ? '+' : ''}${state.values[i]}</span>
              <div class="eq-slider-track">
                <input class="eq-slider-vert" id="eqSlider_${i}" type="range" min="-12" max="12" step="1" value="${state.values[i]}" />
              </div>
              <span class="eq-slider-label">${formatHz(freq)}</span>
            </div>
          `
          ).join('')}
        </div>

        <div class="eq-knobs-row">
          <div class="eq-knob-box">
            <label>Bass Sub-Boost</label>
            <div style="display:flex;align-items:center;gap:12px;">
              <input type="range" id="eqBassBoost" min="0" max="12" step="1" value="${state.bassBoost}" style="flex:1;" />
              <span id="eqBassVal" style="width:36px;font-size:12px;font-weight:700;color:#FA243C;">+${state.bassBoost}dB</span>
            </div>
          </div>
          <div class="eq-knob-box">
            <label>Pre-amp Gain</label>
            <div style="display:flex;align-items:center;gap:12px;">
              <input type="range" id="eqPreamp" min="-6" max="6" step="1" value="${state.preamp}" style="flex:1;" />
              <span id="eqPreampVal" style="width:36px;font-size:12px;font-weight:700;color:#FFF;">${state.preamp > 0 ? '+' : ''}${state.preamp}dB</span>
            </div>
          </div>
        </div>

        <div class="eq-foot">
          <button class="btn-ghost btn-sm" id="eqResetBtn">Reset to Flat</button>
          <button class="btn-ghost btn-sm btn-primary" id="eqDoneBtn">Done</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // Event listeners
    modal.querySelector('#eqCloseBtn').onclick = () => (modal.style.display = 'none');
    modal.querySelector('#eqBackdrop').onclick = () => (modal.style.display = 'none');
    modal.querySelector('#eqDoneBtn').onclick = () => (modal.style.display = 'none');

    modal.querySelector('#eqResetBtn').onclick = () => applyPreset('flat');

    modal.querySelectorAll('.eq-preset-chip').forEach((chip) => {
      chip.onclick = () => applyPreset(chip.dataset.preset);
    });

    BANDS.forEach((_, i) => {
      const slider = modal.querySelector(`#eqSlider_${i}`);
      const valLabel = modal.querySelector(`#eqVal_${i}`);
      slider.oninput = () => {
        const val = parseInt(slider.value, 10);
        state.values[i] = val;
        valLabel.textContent = `${val > 0 ? '+' : ''}${val}`;
        saveState();
      };
    });

    const bassSlider = modal.querySelector('#eqBassBoost');
    const bassVal = modal.querySelector('#eqBassVal');
    bassSlider.oninput = () => {
      state.bassBoost = parseInt(bassSlider.value, 10);
      bassVal.textContent = `+${state.bassBoost}dB`;
      saveState();
    };

    const preampSlider = modal.querySelector('#eqPreamp');
    const preampVal = modal.querySelector('#eqPreampVal');
    preampSlider.oninput = () => {
      state.preamp = parseInt(preampSlider.value, 10);
      preampVal.textContent = `${state.preamp > 0 ? '+' : ''}${state.preamp}dB`;
      saveState();
    };
  }

  function applyPreset(key) {
    const p = PRESETS[key] || PRESETS.flat;
    state.currentPreset = key;
    state.values = [...p.values];
    state.bassBoost = p.bass;

    BANDS.forEach((_, i) => {
      const slider = document.getElementById(`eqSlider_${i}`);
      const valLabel = document.getElementById(`eqVal_${i}`);
      if (slider) slider.value = state.values[i];
      if (valLabel) valLabel.textContent = `${state.values[i] > 0 ? '+' : ''}${state.values[i]}`;
    });

    const bassSlider = document.getElementById('eqBassBoost');
    const bassVal = document.getElementById('eqBassVal');
    if (bassSlider) bassSlider.value = state.bassBoost;
    if (bassVal) bassVal.textContent = `+${state.bassBoost}dB`;

    document.querySelectorAll('.eq-preset-chip').forEach((chip) => {
      chip.classList.toggle('is-active', chip.dataset.preset === key);
    });

    saveState();
    if (window.SWAARA?.toast) {
      window.SWAARA.toast(`EQ preset: ${p.name}`, 'cyan');
    }
  }

  window.openEqualizer = function () {
    injectEqModal();
    const modal = document.getElementById('eqModal');
    if (modal) modal.style.display = 'flex';
  };

  function initEqualizer() {
    loadState();
    const pbRight = document.querySelector('.pb-right');
    if (pbRight && !document.getElementById('eqToggleBtn')) {
      const btn = document.createElement('button');
      btn.id = 'eqToggleBtn';
      btn.className = 'icon-btn pb-icon pb-music-only';
      btn.title = 'Sound Studio & Equalizer';
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>`;
      btn.onclick = () => window.openEqualizer();
      const volWrap = pbRight.querySelector('.pb-volume');
      if (volWrap) {
        pbRight.insertBefore(btn, volWrap);
      } else {
        pbRight.appendChild(btn);
      }
    }
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initEqualizer);
  } else {
    initEqualizer();
  }
})();
