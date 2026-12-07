// ===== KRYPTOS — Main Application =====
(function() {
  'use strict';

  // State
  let currentCategory = 'classic';
  let currentAlgo = 'caesar';
  let isEncrypt = true;
  let history = JSON.parse(localStorage.getItem('kryptos_history') || '[]');
  let matrixEnabled = true;

  // DOM refs
  const $ = id => document.getElementById(id);
  const inputText = $('input-text');
  const outputText = $('output-text');
  const algoBar = $('algorithm-bar');
  const keyInputs = $('key-inputs');
  const inputCount = $('input-char-count');
  const outputCount = $('output-char-count');

  // ===== MATRIX RAIN =====
  function initMatrix() {
    const canvas = $('matrix-rain');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%^&*(){}[]|;:<>?/~αβγδεζηθ';
    const fontSize = 14;
    const columns = Math.floor(canvas.width / fontSize);
    const drops = new Array(columns).fill(1);
    function draw() {
      if (!matrixEnabled) { requestAnimationFrame(draw); return; }
      ctx.fillStyle = 'rgba(10,10,15,0.05)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#00f0ff';
      ctx.font = fontSize + 'px JetBrains Mono';
      for (let i = 0; i < drops.length; i++) {
        const char = chars[Math.floor(Math.random() * chars.length)];
        ctx.globalAlpha = Math.random() * 0.3 + 0.1;
        ctx.fillText(char, i * fontSize, drops[i] * fontSize);
        if (drops[i] * fontSize > canvas.height && Math.random() > 0.975) drops[i] = 0;
        drops[i]++;
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(draw);
    }
    draw();
    window.addEventListener('resize', () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; });
  }

  // ===== PARTICLES =====
  function initParticles() {
    const container = $('particles');
    for (let i = 0; i < 30; i++) {
      const p = document.createElement('div');
      p.className = 'particle';
      p.style.left = Math.random() * 100 + '%';
      p.style.top = Math.random() * 100 + '%';
      p.style.animationDelay = Math.random() * 4 + 's';
      p.style.animationDuration = (3 + Math.random() * 4) + 's';
      container.appendChild(p);
    }
  }

  // ===== NAVIGATION & SLIDING INDICATOR =====
  const navIndicator = $('nav-indicator');
  function updateNavIndicator() {
    if (!navIndicator) return;
    const activeBtn = document.querySelector('#header-nav .nav-btn.active');
    if (!activeBtn || window.innerWidth <= 1060) {
      navIndicator.style.opacity = '0';
      return;
    }
    navIndicator.style.width = activeBtn.offsetWidth + 'px';
    navIndicator.style.transform = `translateX(${activeBtn.offsetLeft - 4}px)`;
    navIndicator.style.opacity = '1';
  }

  function navigateToSection(sectionId, opts = {}) {
    const targetSection = $('section-' + sectionId);
    const targetBtn = document.querySelector(`.nav-btn[data-section="${sectionId}"]`);
    if (!targetSection) return;
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    if (targetBtn) targetBtn.classList.add('active');
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    targetSection.classList.add('active');
    document.querySelector('.header-nav')?.classList.remove('mobile-open');
    updateNavIndicator();

    if (sectionId === 'modern' && opts.mcSub) {
      const subBtn = document.querySelector(`#mc-mode-tabs .cat-btn[data-mc-mode="${opts.mcSub}"]`);
      if (subBtn) subBtn.click();
    }
    if (sectionId === 'cipher' && opts.category && opts.algo) {
      const catBtn = document.querySelector(`#cipher-categories .cat-btn[data-category="${opts.category}"]`);
      if (catBtn) catBtn.click();
      currentAlgo = opts.algo;
      renderAlgorithms();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => navigateToSection(btn.dataset.section));
  });
  $('logo-home-btn')?.addEventListener('click', () => navigateToSection('home'));
  window.addEventListener('resize', updateNavIndicator);

  // Mobile hamburger toggle
  $('mobile-menu-btn')?.addEventListener('click', () => {
    document.querySelector('.header-nav')?.classList.toggle('mobile-open');
  });

  // Landing page CTAs & Bento cards
  document.querySelectorAll('[data-goto]').forEach(el => {
    el.addEventListener('click', () => {
      navigateToSection(el.dataset.goto, { mcSub: el.dataset.mcSub });
    });
  });

  // ===== CIPHER CATEGORIES =====
  document.querySelectorAll('#cipher-categories .cat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#cipher-categories .cat-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentCategory = btn.dataset.category;
      renderAlgorithms();
    });
  });

  function renderAlgorithms() {
    const algos = CipherEngine.algorithms[currentCategory] || [];
    algoBar.innerHTML = algos.map(a =>
      `<button class="algo-btn ${a.id === currentAlgo ? 'active' : ''}" data-algo="${a.id}">${a.name}</button>`
    ).join('');
    algoBar.querySelectorAll('.algo-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        currentAlgo = btn.dataset.algo;
        algoBar.querySelectorAll('.algo-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderKeyInputs();
        updateAlgoInfo();
      });
    });
    // Auto-select first if current not in category
    if (!algos.find(a => a.id === currentAlgo) && algos.length) {
      currentAlgo = algos[0].id;
      algoBar.querySelector('.algo-btn')?.classList.add('active');
    }
    renderKeyInputs();
    updateAlgoInfo();
  }

  function getAlgoInfo(id) {
    for (const cat of Object.values(CipherEngine.algorithms)) {
      const found = cat.find(a => a.id === id);
      if (found) return found;
    }
    return null;
  }

  function renderKeyInputs() {
    const algo = getAlgoInfo(currentAlgo);
    if (!algo || algo.keyLabel === 'None') {
      keyInputs.innerHTML = '';
      return;
    }
    let html = '';
    if (currentAlgo === 'affine') {
      html = `<div class="key-input-group"><label>a, b (comma-separated)</label><input type="text" id="cipher-key" value="5,8" placeholder="5,8"></div>`;
    } else if (currentAlgo === 'caesar') {
      html = `<div class="key-input-group"><label>Shift (0-25)</label><input type="number" id="cipher-key" min="0" max="25" value="3"></div>`;
    } else if (currentAlgo === 'railfence') {
      html = `<div class="key-input-group"><label>Rails</label><input type="number" id="cipher-key" min="2" max="20" value="3"></div>`;
    } else if (currentAlgo === 'substitution') {
      html = `<div class="key-input-group"><label>Key Alphabet (26 chars)</label><input type="text" id="cipher-key" value="ZYXWVUTSRQPONMLKJIHGFEDCBA" maxlength="26"></div>`;
    } else {
      html = `<div class="key-input-group"><label>${algo.keyLabel}</label><input type="text" id="cipher-key" placeholder="Enter key..." value="SECRET"></div>`;
    }
    keyInputs.innerHTML = html;
  }

  function updateAlgoInfo() {
    const algo = getAlgoInfo(currentAlgo);
    if (!algo) return;
    $('algo-info-name').textContent = algo.name;
    $('algo-info-badge').textContent = currentCategory;
    $('algo-info-desc').textContent = algo.desc;
    $('algo-info-security').textContent = '🔓 ' + algo.security + ' Security';
    $('algo-info-type').textContent = '📝 ' + algo.type;
    $('algo-info-key').textContent = '🔑 ' + algo.keyLabel;
  }

  // ===== DIRECTION TOGGLE =====
  $('encrypt-btn').addEventListener('click', () => {
    isEncrypt = true;
    $('encrypt-btn').classList.add('active');
    $('decrypt-btn').classList.remove('active');
  });
  $('decrypt-btn').addEventListener('click', () => {
    isEncrypt = false;
    $('decrypt-btn').classList.add('active');
    $('encrypt-btn').classList.remove('active');
  });

  // ===== PROCESS =====
  $('process-btn').addEventListener('click', processText);

  function processText() {
    const text = inputText.value;
    if (!text) { showToast('Enter some text first', 'error'); return; }
    const key = document.getElementById('cipher-key')?.value || '';
    const result = CipherEngine.process(currentAlgo, text, key, isEncrypt);
    glitchTextAnimation(result, outputText, () => {
      updateCounts();
    });
    // Animate
    $('process-btn').style.transform = 'scale(0.95)';
    setTimeout(() => $('process-btn').style.transform = '', 150);
    // Add to history
    addHistory(currentAlgo, isEncrypt ? 'encrypt' : 'decrypt', text, result, key);
    showToast(isEncrypt ? 'Encrypted!' : 'Decrypted!', 'success');
  }

  // ===== GLITCH EFFECT =====
  function glitchTextAnimation(finalText, element, callback) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%^&*()';
    let iterations = 0;
    const maxIterations = Math.min(20, Math.floor(finalText.length / 2) + 10);
    
    // Disable input temporarily
    element.disabled = true;
    
    const interval = setInterval(() => {
      element.value = finalText.split('').map((char, index) => {
        if (index < iterations) {
          return finalText[index];
        }
        return chars[Math.floor(Math.random() * chars.length)];
      }).join('');
      
      iterations += finalText.length / maxIterations;
      
      if (iterations >= finalText.length) {
        clearInterval(interval);
        element.value = finalText;
        element.disabled = false;
        if (callback) callback();
      }
    }, 30);
  }

  // Enter key shortcut
  inputText.addEventListener('keydown', e => { if (e.ctrlKey && e.key === 'Enter') processText(); });

  // ===== SWAP =====
  $('swap-btn').addEventListener('click', () => {
    const tmp = inputText.value;
    inputText.value = outputText.value;
    outputText.value = tmp;
    updateCounts();
  });

  // ===== CHAR COUNTS =====
  function updateCounts() {
    inputCount.textContent = inputText.value.length + ' chars';
    outputCount.textContent = outputText.value.length + ' chars';
  }
  inputText.addEventListener('input', updateCounts);

  // ===== MORSE PLAYBACK =====
  let audioCtx = null;
  $('play-btn').addEventListener('click', async () => {
    const text = outputText.value.trim();
    if (!text) return;
    
    // Check if it looks like Morse
    if (!/^[.\-/ \n]+$/.test(text)) {
      showToast('Output must be Morse code (. and -) to play', 'error');
      return;
    }
    
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    
    // Reset any previous play state
    $('play-btn').textContent = '⏹️';
    
    const dotLen = 0.08; // 80ms
    let time = audioCtx.currentTime;
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 600; // 600 Hz tone
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    gain.gain.setValueAtTime(0, time);
    
    for (const char of text) {
      if (char === '.') {
        gain.gain.setValueAtTime(1, time);
        time += dotLen;
        gain.gain.setValueAtTime(0, time);
        time += dotLen; // space between parts
      } else if (char === '-') {
        gain.gain.setValueAtTime(1, time);
        time += dotLen * 3;
        gain.gain.setValueAtTime(0, time);
        time += dotLen; // space between parts
      } else if (char === ' ') {
        time += dotLen * 2; // space between letters (1 dot is already added after previous part, so +2 = 3)
      } else if (char === '/') {
        time += dotLen * 6; // space between words (1 dot is already added, so +6 = 7)
      }
    }
    
    osc.start(audioCtx.currentTime);
    osc.stop(time);
    
    osc.onended = () => {
      $('play-btn').textContent = '🔊';
    };
    
    showToast('Playing Morse code...', 'info');
  });

  // ===== CLIPBOARD =====
  $('copy-btn').addEventListener('click', () => {
    if (outputText.value) {
      navigator.clipboard.writeText(outputText.value);
      showToast('Copied to clipboard!', 'success');
    }
  });
  $('paste-btn').addEventListener('click', async () => {
    const text = await navigator.clipboard.readText();
    inputText.value = text;
    updateCounts();
  });

  // ===== DRAG AND DROP =====
  const inputPanel = $('input-panel');
  inputPanel.addEventListener('dragover', (e) => {
    e.preventDefault();
    inputPanel.classList.add('drag-over');
  });
  inputPanel.addEventListener('dragleave', () => {
    inputPanel.classList.remove('drag-over');
  });
  inputPanel.addEventListener('drop', (e) => {
    e.preventDefault();
    inputPanel.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        inputText.value = e.target.result;
        updateCounts();
        showToast('File loaded successfully', 'success');
      };
      reader.onerror = () => showToast('Error reading file', 'error');
      reader.readAsText(file);
    }
  });

  // ===== SAMPLE TEXT =====
  $('sample-btn').addEventListener('click', () => {
    const samples = [
      'The quick brown fox jumps over the lazy dog',
      'Attack at dawn, bring reinforcements',
      'HELLO WORLD THIS IS A SECRET MESSAGE',
      'Cryptography is the practice of secure communication',
      'The enemy knows the system - Claude Shannon',
    ];
    inputText.value = samples[Math.floor(Math.random() * samples.length)];
    updateCounts();
  });

  // ===== DOWNLOAD =====
  $('download-btn').addEventListener('click', () => {
    if (!outputText.value) return;
    const blob = new Blob([outputText.value], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kryptos_${currentAlgo}_${Date.now()}.txt`;
    a.click();
  });

  // ===== CLEAR =====
  $('clear-all-btn').addEventListener('click', () => {
    inputText.value = '';
    outputText.value = '';
    updateCounts();
  });

  // ===== THEME =====
  $('theme-toggle').addEventListener('click', () => {
    matrixEnabled = !matrixEnabled;
    const canvas = $('matrix-rain');
    canvas.style.opacity = matrixEnabled ? '0.06' : '0';
    showToast(matrixEnabled ? 'Matrix effect on' : 'Matrix effect off', 'info');
  });

  // ===== HISTORY =====
  function addHistory(algo, direction, input, output, key) {
    history.unshift({ algo, direction, input: input.substring(0, 200), output: output.substring(0, 200), key, time: new Date().toISOString() });
    if (history.length > 100) history.pop();
    localStorage.setItem('kryptos_history', JSON.stringify(history));
    renderHistory();
  }

  function renderHistory() {
    const list = $('history-list');
    if (!history.length) {
      list.innerHTML = '<div class="history-empty"><span class="empty-icon">🕐</span><p>No operations yet.</p></div>';
      return;
    }
    list.innerHTML = history.map((h, i) => `
      <div class="history-item" data-index="${i}">
        <span class="history-algo">${h.algo.toUpperCase()} ${h.direction === 'encrypt' ? '🔒' : '🔓'}</span>
        <div class="history-preview">
          <div class="history-input-preview">IN: ${escapeHtml(h.input)}</div>
          <div class="history-output-preview">OUT: ${escapeHtml(h.output)}</div>
        </div>
        <span class="history-time">${new Date(h.time).toLocaleTimeString()}</span>
      </div>
    `).join('');
    list.querySelectorAll('.history-item').forEach(item => {
      item.addEventListener('click', () => {
        const h = history[item.dataset.index];
        inputText.value = h.input;
        outputText.value = h.output;
        updateCounts();
        document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
        $('nav-cipher').classList.add('active');
        document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
        $('section-cipher').classList.add('active');
      });
    });
  }

  $('clear-history-btn')?.addEventListener('click', () => {
    history = [];
    localStorage.setItem('kryptos_history', '[]');
    renderHistory();
    showToast('History cleared', 'info');
  });

  $('export-history-btn')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(history, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kryptos_history_${Date.now()}.json`;
    a.click();
  });

  // ===== ANALYSIS HANDLERS =====
  $('run-freq-btn').addEventListener('click', () => {
    const text = $('freq-input').value;
    if (!text) return;
    const result = AnalysisEngine.frequencyAnalysis(text);
    const chart = $('freq-chart');
    const maxCount = Math.max(...result.sorted.map(([,v]) => v.count), 1);
    chart.innerHTML = result.sorted.map(([letter, data]) =>
      `<div class="freq-bar-wrapper"><span class="freq-bar-count">${data.count}</span><div class="freq-bar" style="height:${Math.max(data.count/maxCount*140,2)}px" title="${letter}: ${data.percent}%"></div><span class="freq-bar-label">${letter}</span></div>`
    ).join('');
    $('freq-stats').innerHTML = `
      <div class="freq-stat"><div class="freq-stat-label">Total Letters</div><div class="freq-stat-value">${result.total}</div></div>
      <div class="freq-stat"><div class="freq-stat-label">Unique Chars</div><div class="freq-stat-value">${result.uniqueChars}</div></div>
      <div class="freq-stat"><div class="freq-stat-label">Entropy</div><div class="freq-stat-value">${result.entropy}</div></div>
      <div class="freq-stat"><div class="freq-stat-label">Most Frequent</div><div class="freq-stat-value">${result.sorted[0]?result.sorted[0][0]+' ('+result.sorted[0][1].percent+'%)':'—'}</div></div>
    `;
    $('freq-results').classList.add('visible');
  });

  $('run-brute-btn').addEventListener('click', () => {
    const text = $('brute-input').value;
    if (!text) return;
    const results = AnalysisEngine.bruteForceCaesar(text);
    $('brute-results').innerHTML = results.map((r, i) =>
      `<div class="brute-item ${i===0?'highlight':''}"><span class="brute-shift">Shift ${r.shift}</span><span class="brute-text">${escapeHtml(r.text.substring(0,80))}</span><span class="brute-score">Score: ${r.score}</span></div>`
    ).join('');
  });

  $('run-detect-btn').addEventListener('click', () => {
    const text = $('detect-input').value;
    if (!text) return;
    const results = AnalysisEngine.autoDetect(text);
    $('detect-results').innerHTML = results.map(r =>
      `<div class="detect-item"><div class="detect-label">${r.type}</div><div class="detect-value">${escapeHtml(r.decoded.substring(0,200))}</div><span class="detect-confidence ${r.confidence}">${r.confidence} confidence</span></div>`
    ).join('');
  });

  $('run-ioc-btn').addEventListener('click', () => {
    const text = $('ioc-input').value;
    if (!text) return;
    const result = AnalysisEngine.indexOfCoincidence(text);
    let html = `<div class="result-row result-highlight"><span class="result-row-label">Index of Coincidence</span><span class="result-row-value">${result.ic}</span></div>`;
    html += `<div class="result-row"><span class="result-row-label">Assessment</span><span class="result-row-value">${result.lang}</span></div>`;
    html += '<div style="margin-top:8px;font-size:0.75rem;color:var(--text-muted)">Estimated Key Lengths:</div>';
    result.keyLengths.filter(k=>k.likely).slice(0,5).forEach(k => {
      html += `<div class="result-row"><span class="result-row-label">Length ${k.length}</span><span class="result-row-value">IC: ${k.ic} ✓</span></div>`;
    });
    $('ioc-results').innerHTML = html;
  });

  $('run-kasiski-btn').addEventListener('click', () => {
    const text = $('kasiski-input').value;
    if (!text) return;
    const result = AnalysisEngine.kasiskiExamination(text);
    let html = '<div style="margin-bottom:8px;font-size:0.75rem;color:var(--text-muted)">Most Likely Key Lengths:</div>';
    result.possibleKeyLengths.forEach(k => {
      html += `<div class="result-row"><span class="result-row-label">Length ${k.length}</span><span class="result-row-value">${k.count} factors</span></div>`;
    });
    if (result.trigrams.length) {
      html += '<div style="margin:12px 0 8px;font-size:0.75rem;color:var(--text-muted)">Repeated Trigrams:</div>';
      result.trigrams.slice(0,5).forEach(t => {
        html += `<div class="result-row"><span class="result-row-label">${t.trigram}</span><span class="result-row-value">×${t.positions.length} at positions ${t.positions.slice(0,4).join(', ')}</span></div>`;
      });
    }
    $('kasiski-results').innerHTML = html;
  });

  $('run-stats-btn').addEventListener('click', () => {
    const text = $('stats-input').value;
    if (!text) return;
    const s = AnalysisEngine.textStatistics(text);
    $('stats-results').innerHTML = [
      ['Total Characters', s.len], ['Words', s.words], ['Lines', s.lines],
      ['Letters', s.letters], ['Digits', s.digits], ['Spaces', s.spaces],
      ['Special Chars', s.special], ['Uppercase', s.upper], ['Lowercase', s.lower],
      ['Unique Characters', s.unique], ['Entropy', s.entropy + ' bits'],
    ].map(([l,v]) => `<div class="result-row"><span class="result-row-label">${l}</span><span class="result-row-value">${v}</span></div>`).join('');
  });

  // ===== HASH HANDLERS =====
  $('hash-all-btn').addEventListener('click', async () => {
    const text = $('hash-input').value;
    if (!text) return;
    const results = await HashEngine.hashAll(text);
    $('hash-md5-value').textContent = results.md5;
    $('hash-sha1-value').textContent = results.sha1;
    $('hash-sha256-value').textContent = results.sha256;
    $('hash-sha384-value').textContent = results.sha384;
    $('hash-sha512-value').textContent = results.sha512;
    $('hash-crc32-value').textContent = results.crc32;
    showToast('Hashes generated!', 'success');
  });

  document.querySelectorAll('.hash-copy-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const val = $('hash-' + btn.dataset.hash + '-value').textContent;
      if (val && val !== '—') { navigator.clipboard.writeText(val); showToast('Hash copied!', 'success'); }
    });
  });

  $('compare-btn').addEventListener('click', () => {
    const h1 = $('compare-hash1').value.trim().toLowerCase();
    const h2 = $('compare-hash2').value.trim().toLowerCase();
    const el = $('compare-result');
    if (!h1 || !h2) return;
    if (h1 === h2) { el.className = 'compare-result match'; el.textContent = '✅ MATCH — Hashes are identical'; }
    else { el.className = 'compare-result no-match'; el.textContent = '❌ NO MATCH — Hashes differ'; }
  });

  $('hash-text-mode').addEventListener('click', () => {
    $('hash-text-mode').classList.add('active');
    $('hash-hex-mode').classList.remove('active');
  });
  $('hash-hex-mode').addEventListener('click', () => {
    $('hash-hex-mode').classList.add('active');
    $('hash-text-mode').classList.remove('active');
  });

  // ===== TOAST =====
  function showToast(msg, type = 'info') {
    const toast = document.createElement('div');
    toast.className = 'toast ' + type;
    toast.textContent = msg;
    $('toast-container').appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }

  // ===== UTILS =====
  function escapeHtml(s) {
    const d = document.createElement('div'); d.textContent = s; return d.innerHTML;
  }

  // ===== BRUTE FORCE HANDLERS =====
  let bfResults = [];
  let bfOriginalInput = '';
  let bfSortMode = 'score';

  // Char count for bf input
  const bfInput = $('bf-input');
  if (bfInput) {
    bfInput.addEventListener('input', () => {
      $('bf-char-count').textContent = bfInput.value.length + ' chars';
    });
  }

  // Launch attack
  $('bf-launch-btn')?.addEventListener('click', async () => {
    const text = $('bf-input').value.trim();
    if (!text) { showToast('Enter ciphertext first', 'error'); return; }
    bfOriginalInput = text;

    // Read category filters
    const filter = {
      classic: $('bf-filter-classic').checked,
      encoding: $('bf-filter-encoding').checked,
      modern: $('bf-filter-modern').checked,
      esoteric: $('bf-filter-esoteric').checked,
    };

    if (!filter.classic && !filter.encoding && !filter.modern && !filter.esoteric) {
      showToast('Select at least one category', 'error');
      return;
    }

    // Reset UI
    $('bf-progress-container').style.display = 'block';
    $('bf-progress').style.width = '0%';
    $('bf-progress-percent').textContent = '0%';
    $('bf-progress-label').textContent = 'Initializing...';
    $('bf-results-header').style.display = 'none';
    $('bf-download-btn').style.display = 'none';
    $('bf-results').innerHTML = '<div class="history-empty"><span class="empty-icon">⏳</span><p>Running attack...</p></div>';

    // Disable launch button
    const launchBtn = $('bf-launch-btn');
    launchBtn.disabled = true;
    launchBtn.style.opacity = '0.5';

    try {
      bfResults = await BruteForceEngine.runAll(text, filter, (percent, cipherName) => {
        $('bf-progress').style.width = percent + '%';
        $('bf-progress-percent').textContent = percent + '%';
        $('bf-progress-label').textContent = 'Attacking: ' + cipherName;
      });

      // Sort by score descending
      bfSortMode = 'score';
      $('bf-sort-score').classList.add('active');
      $('bf-sort-cipher').classList.remove('active');
      bfResults.sort((a, b) => b.score - a.score);

      renderBfResults();
      showToast(`Attack complete — ${bfResults.length} candidates found`, 'success');
    } catch (e) {
      showToast('Attack failed: ' + e.message, 'error');
    }

    // Re-enable
    launchBtn.disabled = false;
    launchBtn.style.opacity = '1';
  });

  // Sort toggle
  $('bf-sort-score')?.addEventListener('click', () => {
    bfSortMode = 'score';
    $('bf-sort-score').classList.add('active');
    $('bf-sort-cipher').classList.remove('active');
    bfResults.sort((a, b) => b.score - a.score);
    renderBfResults();
  });
  $('bf-sort-cipher')?.addEventListener('click', () => {
    bfSortMode = 'cipher';
    $('bf-sort-cipher').classList.add('active');
    $('bf-sort-score').classList.remove('active');
    bfResults.sort((a, b) => a.algoName.localeCompare(b.algoName) || b.score - a.score);
    renderBfResults();
  });

  function renderBfResults() {
    const container = $('bf-results');
    const header = $('bf-results-header');

    if (!bfResults.length) {
      header.style.display = 'none';
      $('bf-download-btn').style.display = 'none';
      container.innerHTML = '<div class="history-empty"><span class="empty-icon">🚫</span><p>No plausible decryptions found. The ciphertext may use an unknown key or unsupported algorithm.</p></div>';
      return;
    }

    header.style.display = 'flex';
    $('bf-download-btn').style.display = 'flex';
    $('bf-results-count').textContent = bfResults.length + ' candidate' + (bfResults.length !== 1 ? 's' : '');

    container.innerHTML = bfResults.map((r, i) => {
      const scoreClass = r.score >= 20 ? 'high' : r.score >= 5 ? 'medium' : 'low';
      const scoreLabel = r.score >= 20 ? 'HIGH' : r.score >= 5 ? 'MED' : 'LOW';
      const preview = escapeHtml(r.decrypted.substring(0, 120)) + (r.decrypted.length > 120 ? '...' : '');
      return `
        <div class="bf-result-card score-${scoreClass}" data-index="${i}">
          <div class="bf-card-top">
            <div class="bf-card-cipher">
              <span class="bf-card-name">${escapeHtml(r.algoName)}</span>
              <span class="bf-card-id">${escapeHtml(r.algoId)}</span>
            </div>
            <div class="bf-card-badges">
              <span class="bf-cat-badge ${r.category}">${r.category}</span>
              <span class="bf-score-badge ${scoreClass}">${scoreLabel} ${r.score.toFixed(1)}</span>
            </div>
          </div>
          <div class="bf-card-key">🔑 ${escapeHtml(r.key)}</div>
          <div class="bf-card-preview">${preview}</div>
          <div class="bf-card-bottom">
            <button class="bf-use-btn" data-bf-index="${i}">Use This →</button>
          </div>
        </div>`;
    }).join('');
  }

  // Event-delegated "Use This" handler
  $('bf-results')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.bf-use-btn');
    if (!btn) return;
    const idx = parseInt(btn.dataset.bfIndex);
    const r = bfResults[idx];
    if (!r) return;

    inputText.value = bfOriginalInput;
    outputText.value = r.decrypted;
    updateCounts();

    // Navigate to Ciphers tab
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    $('nav-cipher').classList.add('active');
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    $('section-cipher').classList.add('active');

    showToast('Loaded into Cipher workbench', 'success');
  });

  // Brute Force JSON Download
  $('bf-download-btn')?.addEventListener('click', () => {
    if (!bfResults || bfResults.length === 0) return;
    const blob = new Blob([JSON.stringify(bfResults, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kryptos_bruteforce_${Date.now()}.json`;
    a.click();
    showToast('Downloaded Brute Force results', 'success');
  });

  // ===== MODERN CRYPTO WORKBENCH (PHASE 1) =====
  if (typeof ModernCrypto !== 'undefined' && $('section-modern')) {
    let mcIsEncrypt = true;
    let mcSelectedFile = null;

    // Mode tabs (Passphrase Vault / File Vault / Expert Raw)
    document.querySelectorAll('#mc-mode-tabs .cat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#mc-mode-tabs .cat-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.querySelectorAll('.mc-pane').forEach(p => p.classList.remove('active'));
        $('mc-pane-' + btn.dataset.mcMode)?.classList.add('active');
      });
    });

    // Helper: update char counts & live envelope inspection
    const mcInput = $('mc-input');
    const mcOutput = $('mc-output');
    function updateMcCounts() {
      $('mc-input-count').textContent = mcInput.value.length + ' chars';
      $('mc-output-count').textContent = mcOutput.value.length + ' chars';
    }
    function renderMcMeta(info, isVerified) {
      const card = $('mc-meta-card');
      if (!info || info.error) { card.style.display = 'none'; return; }
      card.style.display = 'flex';
      $('mc-meta-title').textContent = info.format || info.type || 'Envelope Metadata';
      const badge = $('mc-meta-badge');
      if (isVerified === true || info.aadBound) {
        badge.textContent = isVerified === true ? '✅ AUTH TAG VERIFIED' : '🛡️ AEAD HEADER BOUND';
        badge.className = 'algo-badge verified';
      } else if (info.tagBits === 0 || info.tagBytes === 0) {
        badge.textContent = '⚠️ CBC (UNAUTHENTICATED)';
        badge.className = 'algo-badge warn';
      } else {
        badge.textContent = '🔍 INSPECTED';
        badge.className = 'algo-badge';
      }
      const tags = [];
      if (info.algo) tags.push(`Cipher: ${info.algo}`);
      if (info.kdf) tags.push(`KDF: ${info.kdf}`);
      if (info.iterations && !String(info.kdf || '').includes('iter')) tags.push(`Iter: ${info.iterations.toLocaleString()}`);
      if (info.salt || info.saltHex) tags.push(`Salt: ${(info.salt || info.saltHex).slice(0, 16)}…`);
      if (info.nonce || info.nonceHex) tags.push(`Nonce/IV: ${(info.nonce || info.nonceHex).slice(0, 16)}…`);
      if (info.ciphertextBytes != null) tags.push(`Payload: ${info.ciphertextBytes} B`);
      $('mc-meta-tags').innerHTML = tags.map(t => `<span class="meta-tag">${escapeHtml(t)}</span>`).join('');
    }

    mcInput.addEventListener('input', () => {
      updateMcCounts();
      const info = ModernCrypto.inspectEnvelope(mcInput.value);
      if (info && !info.error) {
        renderMcMeta(info, null);
        // Auto-switch to Decrypt when user pastes an envelope
        if (mcIsEncrypt) {
          mcIsEncrypt = false;
          $('mc-dec-btn').classList.add('active');
          $('mc-enc-btn').classList.remove('active');
          $('mc-process-btn').querySelector('.process-text').textContent = 'DECRYPT';
        }
      }
    });

    // Passphrase strength meter & controls
    const mcPwd = $('mc-password');
    function updateStrength() {
      const s = ModernCrypto.estimatePassphraseStrength(mcPwd.value);
      const bar = $('mc-strength-bar');
      bar.style.width = s.percent + '%';
      bar.className = 'mc-strength-bar ' + s.level;
      $('mc-strength-label').textContent = s.bits ? `${s.label} (~${s.bits} bits)` : 'Enter passphrase';
    }
    mcPwd.addEventListener('input', updateStrength);

    $('mc-toggle-pwd').addEventListener('click', () => {
      mcPwd.type = mcPwd.type === 'password' ? 'text' : 'password';
    });
    $('mc-gen-pwd').addEventListener('click', () => {
      mcPwd.value = ModernCrypto.generatePassphrase(5);
      mcPwd.type = 'text';
      updateStrength();
      showToast('Generated CSPRNG passphrase', 'info');
    });

    // Direction toggle
    $('mc-enc-btn').addEventListener('click', () => {
      mcIsEncrypt = true;
      $('mc-enc-btn').classList.add('active');
      $('mc-dec-btn').classList.remove('active');
      $('mc-process-btn').querySelector('.process-text').textContent = 'ENCRYPT';
    });
    $('mc-dec-btn').addEventListener('click', () => {
      mcIsEncrypt = false;
      $('mc-dec-btn').classList.add('active');
      $('mc-enc-btn').classList.remove('active');
      $('mc-process-btn').querySelector('.process-text').textContent = 'DECRYPT';
    });

    // Process (Encrypt / Decrypt text envelope)
    async function runModernText() {
      const text = mcInput.value;
      const pwd = mcPwd.value;
      if (!text) { showToast('Enter input text or ciphertext first', 'error'); return; }
      if (!pwd) { showToast('Enter a passphrase first', 'error'); return; }
      const btn = $('mc-process-btn');
      btn.disabled = true;
      const algo = $('mc-algo').value;
      const iterations = parseInt($('mc-iter').value, 10);
      const aad = $('mc-aad').value;
      try {
        const res = mcIsEncrypt
          ? await ModernCrypto.encryptText(text, pwd, { algo, iterations, aad })
          : await ModernCrypto.decryptText(text, pwd, { aad });
        mcOutput.value = res.output;
        updateMcCounts();
        renderMcMeta(res.meta, res.meta.verified);
        addHistory(res.meta.algo.toUpperCase(), mcIsEncrypt ? 'Encrypt' : 'Decrypt', text.slice(0, 60), res.output.slice(0, 60));
        showToast(mcIsEncrypt ? 'Encrypted with ' + res.meta.algo.toUpperCase() : 'Decrypted & verified!', 'success');
      } catch (e) {
        showToast(e.message || 'Cryptographic operation failed', 'error');
      } finally {
        btn.disabled = false;
      }
    }
    $('mc-process-btn').addEventListener('click', runModernText);

    $('mc-swap-btn').addEventListener('click', () => {
      const tmp = mcInput.value;
      mcInput.value = mcOutput.value;
      mcOutput.value = tmp;
      mcIsEncrypt = !mcIsEncrypt;
      $('mc-enc-btn').classList.toggle('active', mcIsEncrypt);
      $('mc-dec-btn').classList.toggle('active', !mcIsEncrypt);
      $('mc-process-btn').querySelector('.process-text').textContent = mcIsEncrypt ? 'ENCRYPT' : 'DECRYPT';
      updateMcCounts();
    });

    $('mc-paste-btn').addEventListener('click', async () => {
      try { mcInput.value = await navigator.clipboard.readText(); mcInput.dispatchEvent(new Event('input')); showToast('Pasted!', 'info'); }
      catch { showToast('Clipboard access denied', 'error'); }
    });
    $('mc-copy-btn').addEventListener('click', () => {
      if (!mcOutput.value) return;
      navigator.clipboard.writeText(mcOutput.value);
      showToast('Copied to clipboard!', 'success');
    });
    $('mc-download-btn').addEventListener('click', () => {
      if (!mcOutput.value) return;
      const blob = new Blob([mcOutput.value], { type: 'text/plain' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = mcIsEncrypt ? 'kryptos_envelope.txt' : 'kryptos_decrypted.txt';
      a.click();
      showToast('Downloaded!', 'success');
    });

    // ===== FILE VAULT =====
    const dropzone = $('mc-file-dropzone');
    const fileInput = $('mc-file-input');
    const fileStatus = $('mc-file-status');
    function selectMcFile(file) {
      if (!file) return;
      mcSelectedFile = file;
      const kb = (file.size / 1024).toFixed(1);
      const isKryptos = file.name.toLowerCase().endsWith('.kryptos');
      const badge = $('mc-file-selected');
      badge.style.display = 'inline-flex';
      badge.textContent = `${isKryptos ? '🔐' : '📄'} ${file.name} (${kb} KB)${isKryptos ? ' — KRYPTOS Encrypted File' : ''}`;
      fileStatus.textContent = '';
      fileStatus.className = 'mc-file-status';
    }
    dropzone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => selectMcFile(fileInput.files[0]));
    dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('drag-over'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
    dropzone.addEventListener('drop', e => {
      e.preventDefault();
      dropzone.classList.remove('drag-over');
      selectMcFile(e.dataTransfer.files[0]);
    });

    $('mc-file-toggle-pwd').addEventListener('click', () => {
      const el = $('mc-file-password');
      el.type = el.type === 'password' ? 'text' : 'password';
    });
    $('mc-file-gen-pwd').addEventListener('click', () => {
      const el = $('mc-file-password');
      el.value = ModernCrypto.generatePassphrase(5);
      el.type = 'text';
      showToast('Generated CSPRNG file passphrase', 'info');
    });

    function triggerDownload(bytes, filename) {
      const blob = new Blob([bytes], { type: 'application/octet-stream' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }

    $('mc-file-enc-btn').addEventListener('click', async () => {
      if (!mcSelectedFile) { showToast('Select or drop a file first', 'error'); return; }
      const pwd = $('mc-file-password').value;
      if (!pwd) { showToast('Enter a passphrase first', 'error'); return; }
      fileStatus.textContent = 'Deriving key & encrypting file locally...';
      fileStatus.className = 'mc-file-status';
      try {
        const buf = new Uint8Array(await mcSelectedFile.arrayBuffer());
        const algo = $('mc-file-algo').value;
        const iterations = parseInt($('mc-file-iter').value, 10);
        const res = await ModernCrypto.encryptFileBytes(buf, mcSelectedFile.name, pwd, { algo, iterations });
        triggerDownload(res.bytes, res.suggestedName);
        fileStatus.textContent = `✅ Encrypted "${mcSelectedFile.name}" (${res.meta.originalSize.toLocaleString()} B → ${res.meta.encryptedSize.toLocaleString()} B) with ${algo.toUpperCase()}.`;
        fileStatus.className = 'mc-file-status ok';
        showToast('File encrypted & downloaded!', 'success');
      } catch (e) {
        fileStatus.textContent = '❌ ' + e.message;
        fileStatus.className = 'mc-file-status err';
        showToast(e.message, 'error');
      }
    });

    $('mc-file-dec-btn').addEventListener('click', async () => {
      if (!mcSelectedFile) { showToast('Select or drop a .kryptos file first', 'error'); return; }
      const pwd = $('mc-file-password').value;
      if (!pwd) { showToast('Enter the file passphrase first', 'error'); return; }
      fileStatus.textContent = 'Deriving key & verifying auth tag...';
      fileStatus.className = 'mc-file-status';
      try {
        const buf = new Uint8Array(await mcSelectedFile.arrayBuffer());
        const res = await ModernCrypto.decryptFileBytes(buf, pwd);
        triggerDownload(res.bytes, res.filename);
        fileStatus.textContent = `✅ Authenticated & restored "${res.filename}" (${res.meta.decryptedSize.toLocaleString()} B, ${res.meta.algo.toUpperCase()}).`;
        fileStatus.className = 'mc-file-status ok';
        showToast(`Restored ${res.filename}!`, 'success');
      } catch (e) {
        fileStatus.textContent = '❌ ' + e.message;
        fileStatus.className = 'mc-file-status err';
        showToast(e.message, 'error');
      }
    });

    // ===== EXPERT / RAW MODE =====
    $('mc-raw-gen-key').addEventListener('click', () => {
      $('mc-raw-key').value = ModernCrypto.generateHexKey(32);
      showToast('Generated 256-bit random hex key', 'info');
    });
    $('mc-raw-gen-nonce').addEventListener('click', () => {
      const algo = $('mc-raw-algo').value;
      const len = (algo === 'aes-cbc' || algo === 'aes-ctr') ? 16 : 12;
      $('mc-raw-nonce').value = ModernCrypto.generateHexKey(len);
      showToast(`Generated ${len}-byte random ${len === 12 ? 'nonce' : 'IV'}`, 'info');
    });
    $('mc-raw-enc-btn').addEventListener('click', async () => {
      try {
        const out = await ModernCrypto.rawEncrypt({
          algo: $('mc-raw-algo').value,
          keyHex: $('mc-raw-key').value.trim(),
          nonceHex: $('mc-raw-nonce').value.trim(),
          plaintext: $('mc-raw-input').value,
          aad: $('mc-raw-aad').value,
          outputFormat: $('mc-raw-format').value
        });
        $('mc-raw-output').value = out;
        showToast('Raw encryption complete!', 'success');
      } catch (e) { showToast(e.message, 'error'); }
    });
    $('mc-raw-dec-btn').addEventListener('click', async () => {
      try {
        const out = await ModernCrypto.rawDecrypt({
          algo: $('mc-raw-algo').value,
          keyHex: $('mc-raw-key').value.trim(),
          nonceHex: $('mc-raw-nonce').value.trim(),
          ciphertext: $('mc-raw-input').value.trim(),
          aad: $('mc-raw-aad').value,
          inputFormat: $('mc-raw-format').value
        });
        $('mc-raw-output').value = out;
        showToast('Raw decryption complete!', 'success');
      } catch (e) { showToast(e.message, 'error'); }
    });
    $('mc-raw-copy-btn').addEventListener('click', () => {
      if ($('mc-raw-output').value) {
        navigator.clipboard.writeText($('mc-raw-output').value);
        showToast('Copied!', 'success');
      }
    });
  }

  // ===== MOUSE-TRACKING SPOTLIGHT GLOW =====
  document.addEventListener('pointermove', e => {
    const card = e.target.closest?.('.spotlight-card');
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--mouse-x', (e.clientX - rect.left) + 'px');
    card.style.setProperty('--mouse-y', (e.clientY - rect.top) + 'px');
  }, { passive: true });

  // ===== HERO LIVE CRYPTO TERMINAL =====
  if ($('hero-demo-input')) {
    let heroDemoMode = 'aes';
    let heroDemoTimer = null;
    const heroInput = $('hero-demo-input');
    const heroOut = $('hero-demo-output');
    const heroAlgoLabel = $('hero-demo-algo-label');
    const heroBadge = $('hero-demo-badge');
    const heroTelemetry = $('hero-demo-telemetry');

    async function updateHeroDemo() {
      const text = heroInput.value || 'KRYPTOS';
      try {
        if (heroDemoMode === 'aes' && typeof ModernCrypto !== 'undefined') {
          const res = await ModernCrypto.encryptText(text, 'kryptos-demo-key', { algo: 'aes-256-gcm', iterations: 10000 });
          heroAlgoLabel.textContent = 'KRYPTOS1 ENVELOPE · AES-256-GCM';
          heroBadge.textContent = '128-BIT AUTH TAG';
          heroOut.textContent = res.output;
          heroTelemetry.textContent = `Salt: ${res.meta.salt.slice(0, 12)}… · Nonce: ${res.meta.nonce.slice(0, 12)}…`;
        } else if (heroDemoMode === 'chacha' && typeof ModernCrypto !== 'undefined') {
          const res = await ModernCrypto.encryptText(text, 'kryptos-demo-key', { algo: 'chacha20-poly1305', iterations: 10000 });
          heroAlgoLabel.textContent = 'KRYPTOS1 ENVELOPE · RFC 8439 CHACHA20';
          heroBadge.textContent = 'POLY1305 MAC';
          heroOut.textContent = res.output;
          heroTelemetry.textContent = `Salt: ${res.meta.salt.slice(0, 12)}… · Nonce: ${res.meta.nonce.slice(0, 12)}…`;
        } else if (heroDemoMode === 'sha256' && typeof HashEngine !== 'undefined') {
          const res = await HashEngine.hashAll(text);
          heroAlgoLabel.textContent = 'WEB CRYPTO · SHA-256 DIGEST';
          heroBadge.textContent = '256-BIT ONE-WAY';
          heroOut.textContent = res.sha256;
          heroTelemetry.textContent = `Length: 64 hex chars · Input: ${text.length} bytes`;
        } else {
          const out = CipherEngine.caesar(text, 13, true);
          heroAlgoLabel.textContent = 'CLASSICAL · CAESAR ROT13';
          heroBadge.textContent = 'SHIFT +13';
          heroOut.textContent = out;
          heroTelemetry.textContent = `Alphabet: A–Z · Reversible keyless shift`;
        }
      } catch (e) {
        heroOut.textContent = 'Error: ' + e.message;
      }
    }

    document.querySelectorAll('#hero-demo-modes .term-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#hero-demo-modes .term-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        heroDemoMode = btn.dataset.demo;
        updateHeroDemo();
      });
    });
    heroInput.addEventListener('input', () => {
      clearTimeout(heroDemoTimer);
      heroDemoTimer = setTimeout(updateHeroDemo, 140);
    });
    updateHeroDemo();
  }

  // ===== COMMAND PALETTE (Ctrl+K / ⌘K) =====
  const cmdBackdrop = $('cmd-backdrop');
  const cmdInput = $('cmd-input');
  const cmdList = $('cmd-list');
  if (cmdBackdrop && cmdInput && cmdList) {
    const cmdItems = [
      { icon: '🏠', title: 'Home / Overview', cat: 'Section', run: () => navigateToSection('home') },
      { icon: '🛡️', title: 'Modern Vault — AES-256-GCM & ChaCha20', cat: 'Modern', run: () => navigateToSection('modern', { mcSub: 'text' }) },
      { icon: '📁', title: 'Local Binary File Vault (.kryptos)', cat: 'Modern', run: () => navigateToSection('modern', { mcSub: 'file' }) },
      { icon: '⚙️', title: 'Expert / Raw Cipher Mode (Hex Key/IV)', cat: 'Modern', run: () => navigateToSection('modern', { mcSub: 'raw' }) },
      { icon: '📊', title: 'Statistical Cryptanalysis & Auto-Detect', cat: 'Section', run: () => navigateToSection('analysis') },
      { icon: '🔑', title: 'Cryptographic Hashing (SHA-2, MD5, CRC-32)', cat: 'Section', run: () => navigateToSection('hash') },
      { icon: '💥', title: 'Universal Brute-Force Engine', cat: 'Section', run: () => navigateToSection('bruteforce') },
      { icon: '📜', title: 'Operation History', cat: 'Section', run: () => navigateToSection('history') }
    ];
    for (const [cat, algos] of Object.entries(CipherEngine.algorithms)) {
      for (const a of algos) {
        cmdItems.push({
          icon: '🔐',
          title: `${a.name} — ${a.desc}`,
          cat: cat.toUpperCase(),
          run: () => navigateToSection('cipher', { category: cat, algo: a.id })
        });
      }
    }

    let cmdSelected = 0;
    let cmdFiltered = cmdItems;

    function renderCmdList() {
      const q = cmdInput.value.trim().toLowerCase();
      cmdFiltered = q
        ? cmdItems.filter(it => it.title.toLowerCase().includes(q) || it.cat.toLowerCase().includes(q))
        : cmdItems.slice(0, 12);
      cmdSelected = Math.min(cmdSelected, Math.max(0, cmdFiltered.length - 1));
      cmdList.innerHTML = cmdFiltered.length
        ? cmdFiltered.map((it, idx) => `
          <button type="button" class="cmd-item ${idx === cmdSelected ? 'selected' : ''}" data-cmd-idx="${idx}">
            <span class="cmd-item-left"><span>${it.icon}</span><span>${escapeHtml(it.title)}</span></span>
            <span class="cmd-item-cat">${escapeHtml(it.cat)}</span>
          </button>`).join('')
        : '<div class="history-empty" style="padding:28px 12px"><p>No matching tools or ciphers</p></div>';
    }

    function openCmd() {
      cmdBackdrop.classList.add('open');
      cmdBackdrop.setAttribute('aria-hidden', 'false');
      cmdInput.value = '';
      cmdSelected = 0;
      renderCmdList();
      setTimeout(() => cmdInput.focus(), 20);
    }
    function closeCmd() {
      cmdBackdrop.classList.remove('open');
      cmdBackdrop.setAttribute('aria-hidden', 'true');
    }

    $('cmd-palette-btn')?.addEventListener('click', openCmd);
    cmdBackdrop.addEventListener('click', e => { if (e.target === cmdBackdrop) closeCmd(); });
    cmdInput.addEventListener('input', () => { cmdSelected = 0; renderCmdList(); });
    cmdList.addEventListener('click', e => {
      const btn = e.target.closest('.cmd-item');
      if (!btn) return;
      const item = cmdFiltered[parseInt(btn.dataset.cmdIdx, 10)];
      if (item) { closeCmd(); item.run(); }
    });
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        cmdBackdrop.classList.contains('open') ? closeCmd() : openCmd();
      } else if (cmdBackdrop.classList.contains('open')) {
        if (e.key === 'Escape') closeCmd();
        else if (e.key === 'ArrowDown') { e.preventDefault(); cmdSelected = (cmdSelected + 1) % Math.max(1, cmdFiltered.length); renderCmdList(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); cmdSelected = (cmdSelected - 1 + Math.max(1, cmdFiltered.length)) % Math.max(1, cmdFiltered.length); renderCmdList(); }
        else if (e.key === 'Enter' && cmdFiltered[cmdSelected]) { e.preventDefault(); closeCmd(); cmdFiltered[cmdSelected].run(); }
      }
    });
  }

  // ===== INIT =====
  initMatrix();
  initParticles();
  renderAlgorithms();
  renderHistory();
  updateCounts();
  requestAnimationFrame(updateNavIndicator);
})();
