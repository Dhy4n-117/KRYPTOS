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
    if ($('hash-sha3-value')) $('hash-sha3-value').textContent = results.sha3_256;
    if ($('hash-keccak-value')) $('hash-keccak-value').textContent = results.keccak256;
    if ($('hash-blake2b-value')) $('hash-blake2b-value').textContent = results.blake2b512;
    $('hash-crc32-value').textContent = results.crc32;
    showToast('All 9 cryptographic hashes generated!', 'success');
  });

  document.querySelectorAll('.hash-copy-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!btn.dataset.hash) return;
      const el = $('hash-' + btn.dataset.hash + '-value');
      const val = el?.textContent;
      if (val && val !== '—') { navigator.clipboard.writeText(val); showToast('Hash copied!', 'success'); }
    });
  });

  // HMAC & HKDF handlers
  $('run-hmac-btn')?.addEventListener('click', async () => {
    const msg = $('hash-input').value;
    const secret = $('hmac-secret').value;
    const algo = $('hmac-algo').value;
    const out = $('hmac-hkdf-result');
    if (!msg || !secret) { showToast('Enter input text above and a secret key', 'error'); return; }
    try {
      const mac = await HashEngine.hmac(msg, secret, algo);
      out.className = 'compare-result match';
      out.textContent = `HMAC-${algo}: ${mac}`;
      showToast(`HMAC-${algo} computed!`, 'success');
    } catch (e) { out.className = 'compare-result no-match'; out.textContent = '❌ ' + e.message; }
  });

  $('run-hkdf-btn')?.addEventListener('click', async () => {
    const ikm = $('hmac-secret').value || $('hash-input').value;
    const salt = $('hkdf-salt').value;
    const info = $('hkdf-info').value;
    const algo = $('hmac-algo').value;
    const out = $('hmac-hkdf-result');
    if (!ikm) { showToast('Enter IKM (Secret Key or Input Text)', 'error'); return; }
    try {
      const keyHex = await HashEngine.hkdf(ikm, salt, info, 32, algo);
      out.className = 'compare-result match';
      out.textContent = `HKDF-${algo} (32 B): ${keyHex}`;
      showToast('HKDF 256-bit key derived!', 'success');
    } catch (e) { out.className = 'compare-result no-match'; out.textContent = '❌ ' + e.message; }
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
      }, window.__bfCustomWords || []);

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

  // ===== PKI & ASYMMETRIC CRYPTO WORKBENCH (PHASE 2) =====
  if (typeof PKIEngine !== 'undefined' && $('section-pki')) {
    let lastGeneratedKP = null;

    // Sub-mode tabs
    document.querySelectorAll('#pki-mode-tabs .cat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#pki-mode-tabs .cat-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.querySelectorAll('.pki-pane').forEach(p => p.classList.remove('active'));
        $('pki-pane-' + btn.dataset.pkiMode)?.classList.add('active');
      });
    });

    function renderGeneratedKeys() {
      if (!lastGeneratedKP) return;
      const fmt = $('pki-gen-format').value;
      $('pki-pub-out').value = fmt === 'jwk' ? lastGeneratedKP.publicJwk : lastGeneratedKP.publicPem;
      $('pki-priv-out').value = fmt === 'jwk' ? lastGeneratedKP.privateJwk : lastGeneratedKP.privatePem;
    }

    $('pki-gen-format').addEventListener('change', renderGeneratedKeys);

    $('pki-gen-btn').addEventListener('click', async () => {
      const btn = $('pki-gen-btn');
      btn.disabled = true;
      const algo = $('pki-gen-algo').value;
      try {
        lastGeneratedKP = await PKIEngine.generateKeyPair(algo);
        renderGeneratedKeys();
        $('pki-gen-meta').style.display = 'flex';
        $('pki-gen-meta-title').textContent = lastGeneratedKP.algoName;
        $('pki-gen-meta-tags').innerHTML = `
          <span class="meta-tag">SPKI SHA-256: ${escapeHtml(lastGeneratedKP.fingerprintSha256.slice(0, 29))}…</span>
          <span class="meta-tag">Type: ${escapeHtml(lastGeneratedKP.kind.toUpperCase())}</span>
        `;
        showToast(`Generated ${lastGeneratedKP.algoName} keypair!`, 'success');
      } catch (e) {
        showToast(e.message || 'Keypair generation failed', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    const dlText = (txt, name) => {
      if (!txt) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' }));
      a.download = name;
      a.click();
    };
    $('pki-copy-pub').addEventListener('click', () => { if ($('pki-pub-out').value) { navigator.clipboard.writeText($('pki-pub-out').value); showToast('Public key copied!', 'success'); } });
    $('pki-copy-priv').addEventListener('click', () => { if ($('pki-priv-out').value) { navigator.clipboard.writeText($('pki-priv-out').value); showToast('Private key copied!', 'info'); } });
    $('pki-dl-pub').addEventListener('click', () => dlText($('pki-pub-out').value, `kryptos_${lastGeneratedKP?.algo || 'key'}_public.${$('pki-gen-format').value}`));
    $('pki-dl-priv').addEventListener('click', () => dlText($('pki-priv-out').value, `kryptos_${lastGeneratedKP?.algo || 'key'}_private.${$('pki-gen-format').value}`));

    $('pki-use-in-ops').addEventListener('click', () => {
      if (!lastGeneratedKP) return;
      if (lastGeneratedKP.kind === 'derive') {
        $('pki-kex-algo').value = lastGeneratedKP.algo;
        $('pki-kex-priv').value = $('pki-priv-out').value;
        document.querySelector('#pki-mode-tabs .cat-btn[data-pki-mode="kex"]')?.click();
        showToast('Private key loaded into Key Agreement', 'info');
      } else {
        $('pki-ops-algo').value = lastGeneratedKP.algo;
        $('pki-ops-algo').dispatchEvent(new Event('change'));
        $('pki-ops-priv').value = $('pki-priv-out').value;
        $('pki-ops-pub').value = $('pki-pub-out').value;
        document.querySelector('#pki-mode-tabs .cat-btn[data-pki-mode="ops"]')?.click();
        showToast('Keys loaded into Sign / Encrypt workbench', 'info');
      }
    });

    // Sign/Verify & RSA-OAEP Ops
    const opsAlgoEl = $('pki-ops-algo');
    const opsStatus = $('pki-ops-status');
    function syncOpsLabels() {
      const isEnc = opsAlgoEl.value.startsWith('rsa-oaep');
      $('pki-ops-primary-label').textContent = isEnc ? 'ENCRYPT (PUBLIC KEY)' : 'SIGN MESSAGE';
      $('pki-ops-secondary-btn').textContent = isEnc ? 'Decrypt (Private Key)' : 'Verify Signature';
      opsStatus.className = 'compare-result';
      opsStatus.textContent = '';
    }
    opsAlgoEl.addEventListener('change', syncOpsLabels);

    $('pki-ops-primary-btn').addEventListener('click', async () => {
      const algo = opsAlgoEl.value;
      const msg = $('pki-ops-msg').value;
      if (!msg) { showToast('Enter a message first', 'error'); return; }
      try {
        if (algo.startsWith('rsa-oaep')) {
          const ct = await PKIEngine.rsaEncrypt(msg, $('pki-ops-pub').value, algo);
          $('pki-ops-sig').value = ct;
          opsStatus.className = 'compare-result match';
          opsStatus.textContent = `🔒 Encrypted with ${algo.toUpperCase()} (${ct.length} Base64 chars)`;
          showToast('Encrypted with RSA-OAEP!', 'success');
        } else {
          const sig = await PKIEngine.signMessage(msg, $('pki-ops-priv').value, algo);
          $('pki-ops-sig').value = sig;
          opsStatus.className = 'compare-result match';
          opsStatus.textContent = `✍️ Signed with ${algo.toUpperCase()} (${sig.length} Base64 chars)`;
          showToast('Signature generated!', 'success');
        }
      } catch (e) {
        opsStatus.className = 'compare-result no-match';
        opsStatus.textContent = '❌ ' + e.message;
        showToast(e.message, 'error');
      }
    });

    $('pki-ops-secondary-btn').addEventListener('click', async () => {
      const algo = opsAlgoEl.value;
      const sigOrCt = $('pki-ops-sig').value.trim();
      if (!sigOrCt) { showToast('Enter signature or ciphertext first', 'error'); return; }
      try {
        if (algo.startsWith('rsa-oaep')) {
          const pt = await PKIEngine.rsaDecrypt(sigOrCt, $('pki-ops-priv').value, algo);
          $('pki-ops-msg').value = pt;
          opsStatus.className = 'compare-result match';
          opsStatus.textContent = '🔓 RSA-OAEP decryption succeeded!';
          showToast('Decrypted!', 'success');
        } else {
          const msg = $('pki-ops-msg').value;
          const res = await PKIEngine.verifyMessage(msg, sigOrCt, $('pki-ops-pub').value, algo);
          opsStatus.className = res.valid ? 'compare-result match' : 'compare-result no-match';
          opsStatus.textContent = res.valid ? `✅ VALID SIGNATURE (${res.algo})` : `❌ INVALID SIGNATURE — Message or signature was altered (${res.algo})`;
          showToast(res.valid ? 'Signature is VALID!' : 'Signature is INVALID!', res.valid ? 'success' : 'error');
        }
      } catch (e) {
        opsStatus.className = 'compare-result no-match';
        opsStatus.textContent = '❌ ' + e.message;
        showToast(e.message, 'error');
      }
    });

    $('pki-ops-copy-sig').addEventListener('click', () => {
      if ($('pki-ops-sig').value) { navigator.clipboard.writeText($('pki-ops-sig').value); showToast('Copied!', 'success'); }
    });

    // ECDH / X25519 Key Agreement
    $('pki-kex-demo-btn').addEventListener('click', async () => {
      const algo = $('pki-kex-algo').value;
      try {
        const [alice, bob] = await Promise.all([PKIEngine.generateKeyPair(algo), PKIEngine.generateKeyPair(algo)]);
        $('pki-kex-priv').value = alice.privatePem;
        $('pki-kex-pub').value = bob.publicPem;
        showToast(`Loaded demo Alice Private + Bob Public (${algo.toUpperCase()})`, 'info');
      } catch (e) { showToast(e.message, 'error'); }
    });

    $('pki-kex-derive-btn').addEventListener('click', async () => {
      try {
        const res = await PKIEngine.deriveSharedSecret(
          $('pki-kex-priv').value,
          $('pki-kex-pub').value,
          $('pki-kex-algo').value,
          $('pki-kex-info').value || 'KRYPTOS-SESSION-v1'
        );
        $('pki-kex-results').style.display = 'grid';
        $('pki-kex-bits').textContent = res.bits + '-bit';
        $('pki-kex-raw').textContent = res.rawSecretHex;
        $('pki-kex-hkdf').textContent = res.hkdfSessionKeyHex;
        showToast('Shared secret & HKDF-SHA256 session key derived!', 'success');
      } catch (e) { showToast(e.message, 'error'); }
    });
    $('pki-kex-copy-raw').addEventListener('click', () => { navigator.clipboard.writeText($('pki-kex-raw').textContent); showToast('Copied raw secret!', 'success'); });
    $('pki-kex-copy-hkdf').addEventListener('click', () => { navigator.clipboard.writeText($('pki-kex-hkdf').textContent); showToast('Copied HKDF session key!', 'success'); });

    // X.509 & SSH Inspector
    $('pki-inspect-sample').addEventListener('click', () => {
      $('pki-inspect-input').value = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl demo@kryptos.lab';
      showToast('Loaded sample OpenSSH Ed25519 public key', 'info');
    });

    $('pki-inspect-btn').addEventListener('click', async () => {
      const raw = $('pki-inspect-input').value.trim();
      const out = $('pki-inspect-results');
      if (!raw) { showToast('Paste an X.509 PEM certificate or SSH public key', 'error'); return; }
      try {
        if (/^(ssh-|ecdsa-sha2-|sk-ssh-)/.test(raw)) {
          const s = await PKIEngine.inspectSSHKey(raw);
          out.innerHTML = `
            <div class="pki-inspect-card">
              <div class="pki-inspect-head">
                <h3>🔑 OpenSSH Public Key</h3>
                <span class="algo-badge verified">${escapeHtml(s.keyType)}${s.keyBits ? ' · ' + s.keyBits + '-bit' : ''}</span>
              </div>
              <div class="pki-kv-grid">
                <div class="pki-kv"><div class="pki-kv-label">Key Type</div><div class="pki-kv-val">${escapeHtml(s.keyType)}</div></div>
                <div class="pki-kv"><div class="pki-kv-label">Comment</div><div class="pki-kv-val">${escapeHtml(s.comment)}</div></div>
                <div class="pki-kv full"><div class="pki-kv-label">SHA-256 Fingerprint (ssh-keygen -lf)</div><div class="pki-kv-val ok">${escapeHtml(s.fingerprintSha256)}</div></div>
                <div class="pki-kv full"><div class="pki-kv-label">Legacy MD5 Fingerprint</div><div class="pki-kv-val">${escapeHtml(s.fingerprintMd5)}</div></div>
              </div>
            </div>`;
          showToast('SSH public key fingerprinted!', 'success');
        } else {
          const c = await PKIEngine.inspectCertificate(raw);
          const statusText = c.isExpired ? 'EXPIRED' : c.isNotYetValid ? 'NOT YET VALID' : `VALID (${c.daysRemaining}d left)`;
          const statusCls = (c.isExpired || c.isNotYetValid) ? 'warn' : 'verified';
          out.innerHTML = `
            <div class="pki-inspect-card">
              <div class="pki-inspect-head">
                <h3>📜 X.509 Certificate (${escapeHtml(c.version)})</h3>
                <span class="algo-badge ${statusCls}">${escapeHtml(statusText)}${c.isCA ? ' · CA' : ''}</span>
              </div>
              <div class="pki-kv-grid">
                <div class="pki-kv full"><div class="pki-kv-label">Subject</div><div class="pki-kv-val">${escapeHtml(c.subject || '(empty)')}</div></div>
                <div class="pki-kv full"><div class="pki-kv-label">Issuer</div><div class="pki-kv-val">${escapeHtml(c.issuer || '(empty)')}</div></div>
                <div class="pki-kv"><div class="pki-kv-label">Valid From (Not Before)</div><div class="pki-kv-val">${escapeHtml(c.notBefore)}</div></div>
                <div class="pki-kv"><div class="pki-kv-label">Valid Until (Not After)</div><div class="pki-kv-val ${c.isExpired ? 'err' : 'ok'}">${escapeHtml(c.notAfter)}</div></div>
                <div class="pki-kv"><div class="pki-kv-label">Public Key</div><div class="pki-kv-val">${escapeHtml(c.publicKeyAlgorithm)}${c.keyBits ? ' (' + c.keyBits + '-bit)' : ''}</div></div>
                <div class="pki-kv"><div class="pki-kv-label">Signature Algorithm</div><div class="pki-kv-val">${escapeHtml(c.signatureAlgorithm)}</div></div>
                <div class="pki-kv full"><div class="pki-kv-label">Serial Number</div><div class="pki-kv-val">${escapeHtml(c.serialNumber)}</div></div>
                ${c.sans.length ? `<div class="pki-kv full"><div class="pki-kv-label">Subject Alternative Names (SANs)</div><div class="pki-kv-val">${escapeHtml(c.sans.join(', '))}</div></div>` : ''}
                <div class="pki-kv full"><div class="pki-kv-label">SHA-256 Fingerprint</div><div class="pki-kv-val ok">${escapeHtml(c.fingerprintSha256)}</div></div>
                <div class="pki-kv full"><div class="pki-kv-label">SHA-1 Fingerprint</div><div class="pki-kv-val">${escapeHtml(c.fingerprintSha1)}</div></div>
              </div>
            </div>`;
          showToast('X.509 certificate parsed!', 'success');
        }
      } catch (e) {
        out.innerHTML = `<div class="compare-result no-match" style="display:block">❌ ${escapeHtml(e.message)}</div>`;
        showToast(e.message, 'error');
      }
    });
  }

  // ===== TOKENS & FORENSICS WORKBENCH (PHASE 3) =====
  if ($('section-tokens')) {
    document.querySelectorAll('#tok-mode-tabs .cat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#tok-mode-tabs .cat-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.querySelectorAll('.tok-pane').forEach(p => p.classList.remove('active'));
        $('tok-pane-' + btn.dataset.tokMode)?.classList.add('active');
      });
    });

    if (typeof JWTEngine !== 'undefined') {
      const jwtInput = $('jwt-input');
      const jwtHdr = $('jwt-header-out');
      const jwtPay = $('jwt-payload-out');
      const jwtBadge = $('jwt-expiry-badge');
      const jwtAudit = $('jwt-audit-list');
      const jwtRes = $('jwt-verify-result');

      function decodeLiveJwt() {
        const raw = jwtInput.value.trim();
        jwtRes.className = 'compare-result';
        jwtRes.textContent = '';
        if (!raw) {
          jwtHdr.value = ''; jwtPay.value = ''; jwtAudit.innerHTML = ''; jwtBadge.style.display = 'none';
          return;
        }
        try {
          const d = JWTEngine.decode(raw);
          jwtHdr.value = JSON.stringify(d.header, null, 2);
          jwtPay.value = JSON.stringify(d.payload, null, 2);
          jwtBadge.style.display = 'inline-block';
          jwtBadge.textContent = d.expiryStatus.label;
          jwtBadge.className = 'algo-badge ' + (d.expiryStatus.state === 'active' ? 'verified' : d.expiryStatus.state === 'expired' ? 'warn' : '');
          jwtAudit.innerHTML = d.findings.map(f => `
            <div class="jwt-finding ${escapeHtml(f.severity)}">
              <strong>[${escapeHtml(f.severity.toUpperCase())}] ${escapeHtml(f.title)}</strong>
              <span>${escapeHtml(f.detail)}</span>
            </div>`).join('');
        } catch (e) {
          jwtHdr.value = '';
          jwtPay.value = '';
          jwtBadge.style.display = 'none';
          jwtAudit.innerHTML = `<div class="jwt-finding critical"><strong>Parse Error</strong><span>${escapeHtml(e.message)}</span></div>`;
        }
      }

      jwtInput.addEventListener('input', decodeLiveJwt);

      $('jwt-sample-btn').addEventListener('click', async () => {
        const now = Math.floor(Date.now() / 1000);
        const tok = await JWTEngine.signHS({ sub: '117', name: 'Dhy4n', role: 'security-researcher', iat: now, exp: now + 3600 }, 'jwt_secret', 'HS256');
        jwtInput.value = tok;
        decodeLiveJwt();
        showToast('Generated sample HS256 JWT (secret: jwt_secret)', 'info');
      });

      $('jwt-verify-btn').addEventListener('click', async () => {
        try {
          const res = await JWTEngine.verify(jwtInput.value, $('jwt-verify-key').value);
          jwtRes.className = res.valid ? 'compare-result match' : 'compare-result no-match';
          jwtRes.textContent = (res.valid ? '✅ ' : '❌ ') + `${res.reason} (${res.alg})`;
          showToast(res.valid ? 'JWT signature verified!' : 'JWT verification failed', res.valid ? 'success' : 'error');
        } catch (e) {
          jwtRes.className = 'compare-result no-match';
          jwtRes.textContent = '❌ ' + e.message;
          showToast(e.message, 'error');
        }
      });

      $('jwt-audit-secret-btn').addEventListener('click', async () => {
        const btn = $('jwt-audit-secret-btn');
        btn.disabled = true;
        jwtRes.className = 'compare-result match';
        jwtRes.textContent = 'Auditing HMAC token against common weak secrets...';
        try {
          const res = await JWTEngine.crackWeakSecret(jwtInput.value);
          if (res.found) {
            jwtRes.className = 'compare-result no-match';
            jwtRes.textContent = `⚠️ WEAK SECRET FOUND: "${res.secret}" (matched in ${res.tested} attempts / ${res.elapsedMs}ms)`;
            $('jwt-verify-key').value = res.secret;
            showToast(`Weak secret found: "${res.secret}"`, 'error');
          } else {
            jwtRes.className = 'compare-result match';
            jwtRes.textContent = `✅ Not in built-in ${res.total}-word weak secret list (${res.elapsedMs}ms)`;
            showToast('No weak secret matched built-in list', 'success');
          }
        } catch (e) {
          jwtRes.className = 'compare-result no-match';
          jwtRes.textContent = '❌ ' + e.message;
          showToast(e.message, 'error');
        } finally {
          btn.disabled = false;
        }
      });
    }

    if (typeof ModernEncodings !== 'undefined') {
      $('gzip-compress-btn').addEventListener('click', async () => {
        const text = $('gzip-input').value;
        if (!text) { showToast('Enter text to compress', 'error'); return; }
        try {
          const fmt = $('gzip-format').value;
          const res = await ModernEncodings.compressBase64(text, fmt);
          $('gzip-output').value = res.base64;
          const ratio = res.originalBytes ? Math.round((1 - res.compressedBytes / res.originalBytes) * 100) : 0;
          $('gzip-stats').textContent = `${res.originalBytes}B → ${res.compressedBytes}B (${ratio >= 0 ? '-' : '+'}${Math.abs(ratio)}%)`;
          showToast(`Compressed with ${fmt}!`, 'success');
        } catch (e) { showToast(e.message, 'error'); }
      });

      $('gzip-decompress-btn').addEventListener('click', async () => {
        const b64 = $('gzip-input').value.trim();
        if (!b64) { showToast('Enter Base64 compressed payload', 'error'); return; }
        try {
          const fmt = $('gzip-format').value;
          const res = await ModernEncodings.decompressBase64(b64, fmt);
          $('gzip-output').value = res.text;
          $('gzip-stats').textContent = `${res.compressedBytes}B → ${res.decompressedBytes}B`;
          showToast(`Decompressed ${fmt}!`, 'success');
        } catch (e) { showToast('Decompression failed: ' + e.message, 'error'); }
      });

      $('gzip-copy-btn').addEventListener('click', () => {
        if ($('gzip-output').value) { navigator.clipboard.writeText($('gzip-output').value); showToast('Copied!', 'success'); }
      });
    }
  }

  // ===== RECIPE PIPELINE & MAGIC WORKBENCH (PHASE 4) =====
  if (typeof RecipeEngine !== 'undefined' && $('section-recipe')) {
    let recipeSteps = [];
    let lastTrace = [];
    let magicCandidates = [];

    // Sub-mode tabs
    document.querySelectorAll('#rec-mode-tabs .cat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#rec-mode-tabs .cat-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.querySelectorAll('.rec-pane').forEach(p => p.classList.remove('active'));
        $('rec-pane-' + btn.dataset.recMode)?.classList.add('active');
      });
    });

    // Render searchable operations catalog
    const catalogEl = $('rec-catalog');
    const searchEl = $('rec-op-search');
    function renderCatalog() {
      const q = (searchEl.value || '').trim().toLowerCase();
      const ops = q
        ? RecipeEngine.OPERATIONS.filter(op => op.name.toLowerCase().includes(q) || op.cat.toLowerCase().includes(q) || op.id.includes(q))
        : RecipeEngine.OPERATIONS;
      catalogEl.innerHTML = ops.map(op => `
        <button type="button" class="rec-op-btn" data-op-id="${op.id}">
          <span>${escapeHtml(op.name)}</span>
          <span class="rec-op-cat">${escapeHtml(op.cat)}</span>
        </button>`).join('');
    }
    searchEl.addEventListener('input', renderCatalog);
    catalogEl.addEventListener('click', e => {
      const btn = e.target.closest('.rec-op-btn');
      if (!btn) return;
      const op = RecipeEngine.getOperation(btn.dataset.opId);
      if (!op) return;
      const args = {};
      for (const a of op.args) args[a.name] = a.default || '';
      recipeSteps.push({ opId: op.id, args, disabled: false });
      renderRecipeSteps();
      bakeRecipe();
    });

    const stepsEl = $('rec-steps');
    function renderRecipeSteps() {
      if (!recipeSteps.length) {
        stepsEl.innerHTML = '<div class="history-empty" style="padding:36px 16px"><span class="empty-icon">🧪</span><p>Click operations on the left to build a pipeline.</p></div>';
        $('rec-status').textContent = 'Ready · 0 steps';
        return;
      }
      stepsEl.innerHTML = recipeSteps.map((st, idx) => {
        const op = RecipeEngine.getOperation(st.opId);
        const tr = lastTrace[idx];
        const argInputs = (op?.args || []).map(a =>
          `<input type="text" data-step-arg="${a.name}" data-step-idx="${idx}" placeholder="${escapeHtml(a.label)}" value="${escapeHtml(st.args?.[a.name] ?? a.default ?? '')}">`
        ).join('');
        const previewHtml = tr
          ? (tr.error
              ? `<div class="rec-step-preview err">❌ ${escapeHtml(tr.error)}</div>`
              : tr.skipped
                ? '<div class="rec-step-preview">⏸ Skipped</div>'
                : `<div class="rec-step-preview">→ ${escapeHtml((tr.preview || tr.output || '').slice(0, 120))} (${tr.durationMs}ms)</div>`)
          : '';
        return `
          <div class="rec-step-card ${st.disabled ? 'disabled' : ''} ${tr?.error ? 'has-error' : ''}">
            <div class="rec-step-top">
              <span class="rec-step-title">${idx + 1}. ${escapeHtml(op?.name || st.opId)}</span>
              <div class="rec-step-btns">
                <button type="button" class="mini-btn" data-rec-act="up" data-idx="${idx}" title="Move Up">↑</button>
                <button type="button" class="mini-btn" data-rec-act="down" data-idx="${idx}" title="Move Down">↓</button>
                <button type="button" class="mini-btn" data-rec-act="toggle" data-idx="${idx}" title="Enable / Disable">${st.disabled ? '🚫' : '👁️'}</button>
                <button type="button" class="mini-btn" data-rec-act="del" data-idx="${idx}" title="Remove">✕</button>
              </div>
            </div>
            ${argInputs ? `<div class="rec-step-args">${argInputs}</div>` : ''}
            ${previewHtml}
          </div>`;
      }).join('');
    }

    let bakeTimer = null;
    async function bakeRecipe() {
      const input = $('rec-input').value;
      const res = await RecipeEngine.execute(input, recipeSteps);
      lastTrace = res.trace;
      $('rec-output').value = res.output;
      $('rec-status').textContent = res.error
        ? `❌ ${res.error}`
        : `✅ Baked ${recipeSteps.filter(s => !s.disabled).length} active step(s) · ${res.output.length} chars`;
      renderRecipeSteps();
    }

    stepsEl.addEventListener('click', e => {
      const btn = e.target.closest('[data-rec-act]');
      if (!btn) return;
      const idx = parseInt(btn.dataset.idx, 10);
      const act = btn.dataset.recAct;
      if (act === 'del') recipeSteps.splice(idx, 1);
      else if (act === 'toggle') recipeSteps[idx].disabled = !recipeSteps[idx].disabled;
      else if (act === 'up' && idx > 0) [recipeSteps[idx - 1], recipeSteps[idx]] = [recipeSteps[idx], recipeSteps[idx - 1]];
      else if (act === 'down' && idx < recipeSteps.length - 1) [recipeSteps[idx + 1], recipeSteps[idx]] = [recipeSteps[idx], recipeSteps[idx + 1]];
      bakeRecipe();
    });

    stepsEl.addEventListener('input', e => {
      const inp = e.target.closest('[data-step-arg]');
      if (!inp) return;
      const idx = parseInt(inp.dataset.stepIdx, 10);
      recipeSteps[idx].args[inp.dataset.stepArg] = inp.value;
      clearTimeout(bakeTimer);
      bakeTimer = setTimeout(bakeRecipe, 120);
    });

    $('rec-input').addEventListener('input', () => {
      clearTimeout(bakeTimer);
      bakeTimer = setTimeout(bakeRecipe, 120);
    });
    $('rec-bake-btn').addEventListener('click', bakeRecipe);
    $('rec-clear-btn').addEventListener('click', () => {
      recipeSteps = []; lastTrace = []; $('rec-output').value = '';
      renderRecipeSteps();
      showToast('Recipe cleared', 'info');
    });
    $('rec-copy-btn').addEventListener('click', () => {
      if ($('rec-output').value) { navigator.clipboard.writeText($('rec-output').value); showToast('Baked output copied!', 'success'); }
    });
    $('rec-share-btn').addEventListener('click', () => {
      if (!recipeSteps.length) { showToast('Add at least one step to share a recipe', 'error'); return; }
      const hash = RecipeEngine.encodeRecipeHash(recipeSteps);
      const url = `${window.location.origin}${window.location.pathname}${hash}`;
      window.history.replaceState(null, '', hash);
      navigator.clipboard.writeText(url);
      showToast('Shareable #recipe= URL copied! (100% client-side)', 'success');
    });
    $('rec-sample-btn').addEventListener('click', () => {
      $('rec-input').value = 'NGQgNjUgNzMgNzMgNjEgNjcgNjUgMjAgNjUgNmUgNjMgNmYgNjQgNjUgNjQgMjAgNzYgNjkgNjEgMjAgNGIgNTIgNTkgNTAgNTQgNGYgNTMh';
      recipeSteps = [
        { opId: 'base64_dec', args: {}, disabled: false },
        { opId: 'hex_dec', args: {}, disabled: false }
      ];
      bakeRecipe();
      showToast('Loaded sample Base64 → Hex recipe', 'info');
    });

    // Recursive Magic Auto-Unwrapper
    if (typeof MagicEngine !== 'undefined') {
      $('magic-sample-btn').addEventListener('click', async () => {
        const encoded = await RecipeEngine.execute('KRYPTOS{magic_peeled_three_layers_automatically}', [
          { opId: 'url_enc' }, { opId: 'hex_enc' }, { opId: 'base64_enc' }
        ]);
        $('magic-input').value = encoded.output;
        showToast('Loaded 3-layer Base64(Hex(URL(flag))) demo', 'info');
      });

      $('magic-run-btn').addEventListener('click', async () => {
        const raw = $('magic-input').value.trim();
        if (!raw) { showToast('Paste an obfuscated payload first', 'error'); return; }
        const maxDepth = parseInt($('magic-depth').value, 10) || 6;
        const outEl = $('magic-results');
        outEl.innerHTML = '<div class="history-empty"><span class="empty-icon">⏳</span><p>Running BFS multi-layer unwrap...</p></div>';
        magicCandidates = await MagicEngine.unwrap(raw, { maxDepth, limit: 8 });
        if (!magicCandidates.length) {
          outEl.innerHTML = '<div class="history-empty"><span class="empty-icon">🚫</span><p>No decodable layers recognized automatically. Try the Recipe Builder or Brute Force tab.</p></div>';
          return;
        }
        outEl.innerHTML = magicCandidates.map((c, i) => {
          const scoreCls = c.score >= 25 ? 'high' : c.score >= 5 ? 'medium' : 'low';
          const chainHtml = c.path.map(p => `<span class="magic-step-pill">${escapeHtml(p.name)}</span>`).join('<span style="color:var(--text-muted)">→</span>');
          return `
            <div class="bf-result-card score-${scoreCls}">
              <div class="bf-card-top">
                <div class="magic-chain-row">${chainHtml}</div>
                <div class="bf-card-badges">
                  <span class="bf-cat-badge modern">${escapeHtml(c.detectedFormat)}</span>
                  <span class="bf-score-badge ${scoreCls}">Depth ${c.depth} · Score ${c.score}</span>
                </div>
              </div>
              <div class="bf-card-preview">${escapeHtml(c.output.slice(0, 260))}${c.output.length > 260 ? '…' : ''}</div>
              <div class="bf-card-bottom">
                <button type="button" class="bf-use-btn" data-magic-idx="${i}">Open as Recipe →</button>
              </div>
            </div>`;
        }).join('');
        showToast(`Magic found ${magicCandidates.length} multi-layer candidate(s)!`, 'success');
      });

      $('magic-results').addEventListener('click', e => {
        const btn = e.target.closest('[data-magic-idx]');
        if (!btn) return;
        const cand = magicCandidates[parseInt(btn.dataset.magicIdx, 10)];
        if (!cand) return;
        $('rec-input').value = $('magic-input').value.trim();
        recipeSteps = cand.path.map(p => ({ opId: p.opId, args: p.args || {}, disabled: false }));
        document.querySelector('#rec-mode-tabs .cat-btn[data-rec-mode="builder"]')?.click();
        bakeRecipe();
        showToast('Loaded Magic chain into Recipe Pipeline!', 'success');
      });
    }

    renderCatalog();

    // Auto-load shared #recipe=... URL fragment on page load
    if (window.location.hash && window.location.hash.includes('recipe=')) {
      try {
        const loaded = RecipeEngine.decodeRecipeHash(window.location.hash);
        if (loaded && loaded.length) {
          recipeSteps = loaded;
          renderRecipeSteps();
          navigateToSection('recipe');
          showToast(`Loaded shared recipe (${loaded.length} steps)`, 'info');
        }
      } catch {}
    }
  }

  // ===== NEXT-GEN CRYPTANALYSIS & WEB WORKER CRACKER (PHASE 5) =====
  if (typeof CryptanalysisEngine !== 'undefined' && $('bf-mode-tabs')) {
    // Brute-Force sub-mode tabs
    document.querySelectorAll('#bf-mode-tabs .cat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#bf-mode-tabs .cat-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.querySelectorAll('.bf-pane').forEach(p => p.classList.remove('active'));
        $('bf-pane-' + btn.dataset.bfMode)?.classList.add('active');
      });
    });

    // Custom wordlist upload for Universal Brute Force
    window.__bfCustomWords = [];
    $('bf-wordlist-btn')?.addEventListener('click', () => $('bf-wordlist-input').click());
    $('bf-wordlist-input')?.addEventListener('change', async () => {
      const f = $('bf-wordlist-input').files[0];
      if (!f) return;
      const text = await f.text();
      window.__bfCustomWords = text.split(/\r?\n/).map(w => w.trim()).filter(Boolean);
      $('bf-wordlist-badge').textContent = `+${window.__bfCustomWords.length.toLocaleString()} words`;
      showToast(`Loaded ${window.__bfCustomWords.length.toLocaleString()} custom wordlist entries`, 'success');
    });

    // Keyless Crackers (Vigenère / Repeating-Key XOR / Substitution / Playfair)
    const SAMPLE_PARA =
      'Cryptography is the practice and study of techniques for secure communication in the presence of adversarial behavior. ' +
      'Modern cryptography exists at the intersection of mathematics, computer science, and information security.';

    $('kl-sample-btn')?.addEventListener('click', () => {
      const solver = $('kl-solver').value;
      if (solver === 'vigenere') {
        $('kl-input').value = CipherEngine.vigenere(SAMPLE_PARA, 'ZEPPELIN', true);
        showToast('Loaded Vigenère demo (key: ZEPPELIN — not in dictionary!)', 'info');
      } else if (solver === 'xor') {
        const key = 'ICE';
        const bytes = new TextEncoder().encode(SAMPLE_PARA);
        $('kl-input').value = Array.from(bytes).map((b, i) => (b ^ key.charCodeAt(i % key.length)).toString(16).padStart(2, '0')).join('');
        showToast('Loaded Hex Repeating-Key XOR demo (key: ICE)', 'info');
      } else if (solver === 'substitution') {
        $('kl-input').value = CipherEngine.substitutionCipher(SAMPLE_PARA, 'QWERTYUIOPASDFGHJKLZXCVBNM', true);
        showToast('Loaded Substitution demo (QWERTY key alphabet)', 'info');
      } else {
        $('kl-input').value = CipherEngine.playfair(SAMPLE_PARA, 'MONARCHY', true);
        showToast('Loaded Playfair demo (key: MONARCHY)', 'info');
      }
    });

    $('kl-run-btn')?.addEventListener('click', () => {
      const ct = $('kl-input').value.trim();
      if (!ct) { showToast('Paste ciphertext first', 'error'); return; }
      const solver = $('kl-solver').value;
      const maxKey = parseInt($('kl-maxkey').value, 10) || 14;
      const out = $('kl-results');
      out.innerHTML = '<div class="history-empty"><span class="empty-icon">⏳</span><p>Running statistical / simulated annealing solver...</p></div>';

      setTimeout(() => {
        try {
          let cards = [];
          if (solver === 'vigenere') {
            cards = CryptanalysisEngine.crackVigenere(ct, maxKey).map(r => ({
              title: `Keyless Vigenère · Key: "${r.key}"`,
              meta: `Length ${r.keyLength} · IC ${r.ic}`,
              score: r.score,
              decrypted: r.decrypted
            }));
          } else if (solver === 'xor') {
            cards = CryptanalysisEngine.crackRepeatingXor(ct, { maxKeyLen: maxKey }).map(r => ({
              title: `Repeating-Key XOR · Key: "${r.key}"`,
              meta: `Hex 0x${r.keyHex} · Hamming ${r.hamming}`,
              score: r.score,
              decrypted: r.decrypted
            }));
          } else if (solver === 'substitution') {
            const r = CryptanalysisEngine.crackSubstitution(ct, { restarts: 8, steps: 2200 });
            cards = [{ title: 'Substitution (Simulated Annealing)', meta: `Recovered Alphabet: ${r.key}`, score: r.score, decrypted: r.decrypted }];
          } else {
            const r = CryptanalysisEngine.crackPlayfair(ct, { restarts: 4, steps: 1400 });
            cards = [{ title: 'Playfair (Simulated Annealing)', meta: `5×5 Key Square: ${r.keySquare}`, score: r.score, decrypted: r.decrypted }];
          }

          if (!cards.length) {
            out.innerHTML = '<div class="history-empty"><span class="empty-icon">🚫</span><p>Input too short for statistical key recovery.</p></div>';
            return;
          }
          out.innerHTML = cards.map(c => {
            const cls = c.score >= 20 ? 'high' : c.score >= 5 ? 'medium' : 'low';
            return `
              <div class="bf-result-card score-${cls}">
                <div class="bf-card-top">
                  <span class="bf-card-name">${escapeHtml(c.title)}</span>
                  <span class="bf-score-badge ${cls}">Fitness ${c.score}</span>
                </div>
                <div class="bf-card-key">${escapeHtml(c.meta)}</div>
                <div class="bf-card-preview">${escapeHtml(c.decrypted.slice(0, 320))}${c.decrypted.length > 320 ? '…' : ''}</div>
              </div>`;
          }).join('');
          showToast(`Keyless solver found ${cards.length} candidate(s)!`, 'success');
        } catch (e) {
          showToast(e.message, 'error');
        }
      }, 20);
    });

    // Web Worker Hash Wordlist Cracker
    let hcWords = Array.from(new Set([
      ...(typeof JWTEngine !== 'undefined' ? JWTEngine.COMMON_SECRETS : []),
      ...(typeof BruteForceEngine !== 'undefined' ? BruteForceEngine.DICTIONARY.map(w => w.toLowerCase()) : []),
      'kryptos2026', 'letmein123', 'qwerty123', 'password1', 'welcome1', 'abc12345', 'iloveyou1'
    ]));
    let activeHashWorker = null;

    $('hc-upload-btn')?.addEventListener('click', () => $('hc-wordlist-file').click());
    $('hc-wordlist-file')?.addEventListener('change', async () => {
      const f = $('hc-wordlist-file').files[0];
      if (!f) return;
      const text = await f.text();
      hcWords = text.split(/\r?\n/).map(w => w.trim()).filter(Boolean);
      $('hc-wordlist-info').textContent = `${f.name} (${hcWords.length.toLocaleString()} words)`;
      showToast(`Loaded ${hcWords.length.toLocaleString()} words into Hash Cracker`, 'success');
    });

    $('hc-run-btn')?.addEventListener('click', async () => {
      const target = $('hc-hash').value.trim();
      const algo = CryptanalysisEngine.detectHashAlgo(target);
      const resEl = $('hc-result');
      if (!algo) {
        resEl.className = 'compare-result no-match';
        resEl.textContent = '❌ Invalid hex hash length (supported: 32=MD5, 40=SHA-1, 64=SHA-256, 96=SHA-384, 128=SHA-512)';
        return;
      }
      if (activeHashWorker) { activeHashWorker.terminate(); activeHashWorker = null; }
      $('hc-progress-box').style.display = 'block';
      $('hc-progress-fill').style.width = '0%';
      $('hc-progress-percent').textContent = '0%';
      $('hc-progress-label').textContent = `Cracking ${algo} across ${hcWords.length.toLocaleString()} words (Web Worker)...`;
      resEl.className = 'compare-result';
      resEl.textContent = '';

      const finish = (data) => {
        $('hc-progress-fill').style.width = '100%';
        $('hc-progress-percent').textContent = '100%';
        if (data.found) {
          resEl.className = 'compare-result match';
          resEl.textContent = `✅ CRACKED (${data.algo}): "${data.plaintext}" — ${data.tested.toLocaleString()} hashes in ${data.elapsedMs}ms`;
          showToast(`Hash cracked: "${data.plaintext}"`, 'success');
        } else {
          resEl.className = 'compare-result no-match';
          resEl.textContent = `🚫 Not found in ${data.total.toLocaleString()} wordlist entries (${data.elapsedMs}ms)`;
          showToast('Hash not found in wordlist', 'info');
        }
      };

      try {
        activeHashWorker = new Worker('hash-worker.js');
        activeHashWorker.onmessage = (ev) => {
          const d = ev.data;
          if (d.type === 'progress') {
            $('hc-progress-fill').style.width = d.percent + '%';
            $('hc-progress-percent').textContent = d.percent + '%';
            $('hc-progress-label').textContent = `Tested ${d.tested.toLocaleString()} / ${d.total.toLocaleString()} (${algo})...`;
          } else if (d.type === 'done') {
            activeHashWorker.terminate(); activeHashWorker = null;
            finish(d);
          } else if (d.type === 'error') {
            resEl.className = 'compare-result no-match';
            resEl.textContent = '❌ ' + d.message;
          }
        };
        activeHashWorker.onerror = async () => {
          // Graceful fallback if Worker is blocked (e.g. file:// origin)
          activeHashWorker = null;
          const d = await CryptanalysisEngine.crackHashWithWordlist(target, hcWords);
          finish(d);
        };
        activeHashWorker.postMessage({ targetHash: target, algo, words: hcWords });
      } catch {
        const d = await CryptanalysisEngine.crackHashWithWordlist(target, hcWords);
        finish(d);
      }
    });
  }

  // ===== STEGANOGRAPHY & BINARY FORENSICS WORKBENCH (PHASE 6) =====
  if (typeof ForensicsEngine !== 'undefined' && $('section-forensics')) {
    let loadedImageData = null; // { width, height, data: Uint8ClampedArray, name }
    let loadedBinBytes = null;
    let hexOffset = 0;
    const HEX_PAGE = 512;

    // Sub-mode tabs
    document.querySelectorAll('#for-mode-tabs .cat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#for-mode-tabs .cat-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.querySelectorAll('.for-pane').forEach(p => p.classList.remove('active'));
        $('for-pane-' + btn.dataset.forMode)?.classList.add('active');
        if (btn.dataset.forMode === 'bitplane' && loadedImageData) renderBitPlane();
      });
    });

    const stegoCanvas = $('stego-canvas');
    const bpCanvas = $('bp-canvas');

    function loadImageFile(file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          stegoCanvas.width = img.width;
          stegoCanvas.height = img.height;
          const ctx = stegoCanvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0);
          const idata = ctx.getImageData(0, 0, img.width, img.height);
          loadedImageData = { width: img.width, height: img.height, data: idata.data, name: file.name };
          const cap = ForensicsEngine.maxLsbCapacityBytes(idata.data.length);
          $('stego-cap').textContent = `${img.width}×${img.height} · Max ${(cap / 1024).toFixed(1)} KB`;
          const info = $('stego-file-info');
          info.style.display = 'inline-flex';
          info.textContent = `🖼️ ${file.name} (${img.width}×${img.height})`;
          $('stego-status').textContent = '';
          renderBitPlane();
          showToast(`Loaded ${file.name} into Canvas`, 'success');
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    }

    const stegoDrop = $('stego-dropzone');
    const stegoInput = $('stego-file-input');
    stegoDrop.addEventListener('click', () => stegoInput.click());
    stegoInput.addEventListener('change', () => loadImageFile(stegoInput.files[0]));
    stegoDrop.addEventListener('dragover', e => { e.preventDefault(); stegoDrop.classList.add('drag-over'); });
    stegoDrop.addEventListener('dragleave', () => stegoDrop.classList.remove('drag-over'));
    stegoDrop.addEventListener('drop', e => { e.preventDefault(); stegoDrop.classList.remove('drag-over'); loadImageFile(e.dataTransfer.files[0]); });

    $('stego-embed-btn').addEventListener('click', async () => {
      if (!loadedImageData) { showToast('Load an image first', 'error'); return; }
      const text = $('stego-text').value;
      if (!text) { showToast('Enter secret payload to embed', 'error'); return; }
      const pass = $('stego-pass').value;
      const st = $('stego-status');
      try {
        const res = await ForensicsEngine.embedTextInImageData(loadedImageData.data, text, pass);
        const ctx = stegoCanvas.getContext('2d');
        const outImg = new ImageData(res.rgba, loadedImageData.width, loadedImageData.height);
        ctx.putImageData(outImg, 0, 0);
        loadedImageData.data = res.rgba;
        renderBitPlane();
        // Download lossless PNG
        stegoCanvas.toBlob(blob => {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = loadedImageData.name.replace(/\.[^.]+$/, '') + '_stego.png';
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        }, 'image/png');
        st.className = 'mc-file-status ok';
        st.textContent = `✅ Embedded ${res.usedBytes} B (${res.utilizationPct}% capacity${res.encrypted ? ', AES-256-GCM encrypted' : ''}) and exported lossless PNG!`;
        showToast('Stego PNG generated & downloaded!', 'success');
      } catch (e) {
        st.className = 'mc-file-status err';
        st.textContent = '❌ ' + e.message;
        showToast(e.message, 'error');
      }
    });

    $('stego-extract-btn').addEventListener('click', async () => {
      if (!loadedImageData) { showToast('Load a PNG image first', 'error'); return; }
      const pass = $('stego-pass').value;
      const st = $('stego-status');
      try {
        const res = await ForensicsEngine.extractTextFromImageData(loadedImageData.data, pass);
        if (!res.found) {
          st.className = 'mc-file-status err';
          st.textContent = '🚫 No KRYPTOS LSB steganography header ("KSTG") found in this image.';
          showToast('No hidden payload found', 'info');
          return;
        }
        if (res.locked) {
          st.className = 'mc-file-status err';
          st.textContent = '🔐 Hidden payload is AES-256-GCM encrypted! Enter the passphrase above and click Extract again.';
          showToast('Passphrase required to decrypt hidden payload', 'error');
          return;
        }
        $('stego-text').value = res.text;
        st.className = 'mc-file-status ok';
        st.textContent = `✅ Extracted hidden payload (${res.text.length} chars${res.encrypted ? ' · AES-256-GCM authenticated' : ''})!`;
        showToast('Hidden payload extracted!', 'success');
      } catch (e) {
        st.className = 'mc-file-status err';
        st.textContent = '❌ ' + e.message;
        showToast(e.message, 'error');
      }
    });

    // Bit-Plane Visualizer
    function renderBitPlane() {
      if (!loadedImageData) return;
      const ch = $('bp-channel').value;
      const bit = parseInt($('bp-bit').value, 10) || 0;
      bpCanvas.width = loadedImageData.width;
      bpCanvas.height = loadedImageData.height;
      const plane = ForensicsEngine.extractBitPlane(loadedImageData.data, ch, bit);
      bpCanvas.getContext('2d').putImageData(new ImageData(plane, loadedImageData.width, loadedImageData.height), 0, 0);
      $('bp-info').textContent = `${loadedImageData.name} · Channel: ${ch.toUpperCase()} · Bit ${bit}`;
    }
    $('bp-channel').addEventListener('change', renderBitPlane);
    $('bp-bit').addEventListener('change', renderBitPlane);
    $('bp-load-btn').addEventListener('click', () => stegoInput.click());

    // Binary Hex Dump & Sliding-Window Entropy Heatmap
    function renderHexPage() {
      if (!loadedBinBytes) return;
      $('hexdump-pre').textContent = ForensicsEngine.formatHexDump(loadedBinBytes, { offset: hexOffset, limit: HEX_PAGE });
      const end = Math.min(loadedBinBytes.length, hexOffset + HEX_PAGE);
      $('hex-page-info').textContent = `0x${hexOffset.toString(16).padStart(8, '0')} – 0x${end.toString(16).padStart(8, '0')} / ${loadedBinBytes.length.toLocaleString()} B`;
    }

    function drawEntropyHeatmap(ent) {
      const canvas = $('entropy-canvas');
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#070910';
      ctx.fillRect(0, 0, w, h);

      // Reference line at 7.2 bits/byte (encrypted/compressed threshold)
      const yThresh = h - (7.2 / 8) * (h - 20) - 10;
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.35)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(0, yThresh); ctx.lineTo(w, yThresh); ctx.stroke();
      ctx.setLineDash([]);

      const wins = ent.windows;
      const barW = Math.max(2, w / Math.max(1, wins.length));
      wins.forEach((pt, idx) => {
        const bh = (pt.entropy / 8) * (h - 20);
        const x = idx * barW;
        const y = h - bh - 10;
        ctx.fillStyle = pt.entropy >= 7.2 ? '#f472b6' : pt.entropy >= 5.5 ? '#f59e0b' : '#22d3ee';
        ctx.fillRect(x, y, Math.max(1, barW - 1), bh);
      });
    }

    async function inspectBinaryFile(file) {
      if (!file) return;
      loadedBinBytes = new Uint8Array(await file.arrayBuffer());
      hexOffset = 0;

      const info = $('hex-file-info');
      info.style.display = 'inline-flex';
      info.textContent = `🧬 ${file.name} (${loadedBinBytes.length.toLocaleString()} bytes)`;

      const sigs = ForensicsEngine.detectFileSignatures(loadedBinBytes);
      const ent = ForensicsEngine.slidingEntropy(loadedBinBytes, 256, 128);
      const embHtml = sigs.embedded.length
        ? sigs.embedded.map(e => `${e.name} @ 0x${e.offset.toString(16)}`).join(', ')
        : 'None detected';

      const grid = $('hex-meta-grid');
      grid.style.display = 'grid';
      grid.innerHTML = `
        <div class="pki-kv"><div class="pki-kv-label">Primary File Signature</div><div class="pki-kv-val ok">${escapeHtml(sigs.primary.name)} (${escapeHtml(sigs.primary.ext)})</div></div>
        <div class="pki-kv"><div class="pki-kv-label">Overall Shannon Entropy</div><div class="pki-kv-val">${ent.overall} / 8.0 bits · ${escapeHtml(ent.classification)}</div></div>
        <div class="pki-kv full"><div class="pki-kv-label">Embedded / Polyglot Signatures</div><div class="pki-kv-val">${escapeHtml(embHtml)}</div></div>
      `;

      $('entropy-panel').style.display = 'flex';
      $('entropy-summary').textContent = `Overall ${ent.overall} bits/B · ${ent.highEntropyRegions} high-entropy window(s) (≥7.2)`;
      drawEntropyHeatmap(ent);

      $('hexdump-panel').style.display = 'flex';
      renderHexPage();
      showToast(`Analyzed ${file.name} (${sigs.primary.name})`, 'success');
    }

    const hexDrop = $('hex-dropzone');
    const hexInput = $('hex-file-input');
    hexDrop.addEventListener('click', () => hexInput.click());
    hexInput.addEventListener('change', () => inspectBinaryFile(hexInput.files[0]));
    hexDrop.addEventListener('dragover', e => { e.preventDefault(); hexDrop.classList.add('drag-over'); });
    hexDrop.addEventListener('dragleave', () => hexDrop.classList.remove('drag-over'));
    hexDrop.addEventListener('drop', e => { e.preventDefault(); hexDrop.classList.remove('drag-over'); inspectBinaryFile(e.dataTransfer.files[0]); });

    $('hex-prev-btn').addEventListener('click', () => { hexOffset = Math.max(0, hexOffset - HEX_PAGE); renderHexPage(); });
    $('hex-next-btn').addEventListener('click', () => { if (loadedBinBytes && hexOffset + HEX_PAGE < loadedBinBytes.length) { hexOffset += HEX_PAGE; renderHexPage(); } });
  }

  // ===== SHAMIR SECRET SHARING & BIP-39 SEED LAB =====
  if (typeof SecretSeedLab !== 'undefined' && $('section-vault')) {
    document.querySelectorAll('#vault-mode-tabs .cat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#vault-mode-tabs .cat-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.querySelectorAll('.vault-pane').forEach(p => p.classList.remove('active'));
        $('vault-pane-' + btn.dataset.vaultMode)?.classList.add('active');
      });
    });

    // Shamir Secret Sharing
    const sssStatus = $('sss-status');
    $('sss-split-btn')?.addEventListener('click', () => {
      try {
        const secret = $('sss-secret').value;
        const n = parseInt($('sss-total').value, 10);
        const k = parseInt($('sss-threshold').value, 10);
        const shares = SecretSeedLab.splitSecret(secret, n, k);
        $('sss-shares').value = shares.join('\n');
        sssStatus.className = 'compare-result match';
        sssStatus.textContent = `Split secret into ${n} shares over GF(256). Any ${k} shares reconstruct the original secret; ${k - 1} shares reveal zero information.`;
        showToast(`Generated ${n} Shamir shares (${k}-of-${n})`, 'success');
      } catch (e) {
        sssStatus.className = 'compare-result no-match';
        sssStatus.textContent = e.message;
        showToast(e.message, 'error');
      }
    });

    $('sss-combine-btn')?.addEventListener('click', () => {
      try {
        const res = SecretSeedLab.combineShares($('sss-shares').value);
        $('sss-secret').value = res.text;
        sssStatus.className = 'compare-result match';
        sssStatus.textContent = `Reconstructed secret (${res.bytes.length} bytes) from ${res.usedShares} shares using Lagrange interpolation at x=0.`;
        showToast('Secret reconstructed!', 'success');
      } catch (e) {
        sssStatus.className = 'compare-result no-match';
        sssStatus.textContent = e.message;
        showToast(e.message, 'error');
      }
    });

    $('sss-copy-btn')?.addEventListener('click', () => {
      if ($('sss-shares').value) { navigator.clipboard.writeText($('sss-shares').value); showToast('Shares copied!', 'success'); }
    });

    // BIP-39 Entropy & Seed Derivation
    async function renderBip39Entropy(info) {
      const out = $('bip39-ent-out');
      out.style.display = 'grid';
      out.innerHTML = `
        <div class="pki-kv"><div class="pki-kv-label">Entropy Size &amp; Word Count</div><div class="pki-kv-val ok">${info.entropyBits}-bit -> ${info.wordCount} BIP-39 words</div></div>
        <div class="pki-kv"><div class="pki-kv-label">SHA-256 Checksum Bits</div><div class="pki-kv-val">${escapeHtml(info.checksumBits)} (${info.checksumBits.length} bits)</div></div>
        <div class="pki-kv full"><div class="pki-kv-label">11-Bit BIP-39 Wordlist Indices (0-2047)</div><div class="pki-kv-val">[${info.wordIndices.join(', ')}]</div></div>
      `;
    }

    $('bip39-gen-ent')?.addEventListener('click', async () => {
      const bits = parseInt($('bip39-bits').value, 10) || 128;
      const info = await SecretSeedLab.generateBip39Entropy(bits);
      $('bip39-entropy').value = info.entropyHex;
      renderBip39Entropy(info);
      showToast(`Generated ${bits}-bit CSPRNG entropy`, 'info');
    });

    $('bip39-inspect-ent')?.addEventListener('click', async () => {
      try {
        const info = await SecretSeedLab.inspectBip39Entropy($('bip39-entropy').value);
        renderBip39Entropy(info);
        showToast('BIP-39 entropy checksum verified', 'success');
      } catch (e) { showToast(e.message, 'error'); }
    });

    $('bip39-sample-btn')?.addEventListener('click', () => {
      $('bip39-mnemonic').value = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
      $('bip39-pass').value = 'TREZOR';
      showToast('Loaded official BIP-39 test vector', 'info');
    });

    $('bip39-derive-btn')?.addEventListener('click', async () => {
      try {
        const res = await SecretSeedLab.mnemonicToSeed($('bip39-mnemonic').value, $('bip39-pass').value);
        const out = $('bip39-seed-out');
        out.style.display = 'grid';
        out.innerHTML = `
          <div class="pki-kv"><div class="pki-kv-label">Word Count</div><div class="pki-kv-val ${res.validWordCount ? 'ok' : ''}">${res.wordCount} words (${res.validWordCount ? 'standard BIP-39 length' : 'non-standard length'})</div></div>
          <div class="pki-kv"><div class="pki-kv-label">KDF Parameters</div><div class="pki-kv-val">PBKDF2-HMAC-SHA512 · 2048 iter</div></div>
          <div class="pki-kv full"><div class="pki-kv-label">512-Bit BIP-39 Master Seed</div><div class="pki-kv-val ok">${escapeHtml(res.seedHex)}</div></div>
          <div class="pki-kv full"><div class="pki-kv-label">BIP-32 Master Private Key (IL)</div><div class="pki-kv-val">${escapeHtml(res.masterPrivateKeyHex)}</div></div>
          <div class="pki-kv full"><div class="pki-kv-label">BIP-32 Master Chain Code (IR)</div><div class="pki-kv-val">${escapeHtml(res.masterChainCodeHex)}</div></div>
        `;
        showToast('Derived BIP-39 seed & BIP-32 root!', 'success');
      } catch (e) { showToast(e.message, 'error'); }
    });
  }

  // ===== TOTP (RFC 6238), PASSWORD LAB & LOCAL ENCRYPTED VAULT =====
  if (typeof AuthVaultLab !== 'undefined' && $('vault-pane-totp')) {
    // Live TOTP 2FA Authenticator
    async function refreshTotp() {
      const rawInput = ($('totp-secret')?.value || '').trim();
      if (!rawInput) return;
      try {
        let secret = rawInput;
        let algorithm = $('totp-algo').value;
        let digits = parseInt($('totp-digits').value, 10) || 6;
        let period = parseInt($('totp-period').value, 10) || 30;
        if (rawInput.toLowerCase().startsWith('otpauth://')) {
          const parsed = AuthVaultLab.parseOtpAuthUri(rawInput);
          secret = parsed.secret;
          algorithm = parsed.algorithm;
          digits = parsed.digits;
          period = parsed.period;
        }
        const res = await AuthVaultLab.generateTOTP(secret, { algorithm, digits, period });
        const mid = Math.ceil(res.code.length / 2);
        $('totp-code-value').textContent = res.code.slice(0, mid) + ' ' + res.code.slice(mid);
        $('totp-code-value').dataset.rawCode = res.code;
        $('totp-meta-label').textContent = `RFC 6238 LIVE CODE · ${res.algorithm} · ${res.period}s`;
        $('totp-timer-text').textContent = `Refreshes in ${res.remainingSeconds}s (counter #${res.counter})`;
        $('totp-timer-bar').style.width = ((res.remainingSeconds / res.period) * 100) + '%';
        $('totp-uri-preview').textContent = AuthVaultLab.buildOtpAuthUri({ secret, algorithm, digits, period });
      } catch (e) {
        $('totp-code-value').textContent = 'INVALID';
        $('totp-timer-text').textContent = e.message;
      }
    }

    $('totp-gen-secret')?.addEventListener('click', () => {
      $('totp-secret').value = AuthVaultLab.generateBase32Secret(20);
      refreshTotp();
      showToast('Generated 160-bit Base32 TOTP secret', 'info');
    });
    ['totp-secret', 'totp-algo', 'totp-digits', 'totp-period'].forEach(id => {
      $(id)?.addEventListener('input', refreshTotp);
      $(id)?.addEventListener('change', refreshTotp);
    });
    $('totp-copy-btn')?.addEventListener('click', () => {
      const code = $('totp-code-value').dataset.rawCode;
      if (code) { navigator.clipboard.writeText(code); showToast('TOTP code copied!', 'success'); }
    });
    refreshTotp();
    setInterval(refreshTotp, 1000);

    // Password & Diceware Generator Lab
    const pgLen = $('pg-len');
    pgLen?.addEventListener('input', () => { $('pg-len-val').textContent = pgLen.value; });

    function runPassGen() {
      try {
        const res = AuthVaultLab.generatePassword({
          length: parseInt(pgLen.value, 10),
          upper: $('pg-upper').checked,
          lower: $('pg-lower').checked,
          digits: $('pg-digits').checked,
          symbols: $('pg-symbols').checked,
          excludeAmbiguous: $('pg-noamb').checked
        });
        $('pg-output').value = res.password;
        $('pg-entropy-label').textContent = `Entropy: ~${res.entropyBits} bits (unbiased CSPRNG, pool size ${res.poolSize})`;
      } catch (e) { showToast(e.message, 'error'); }
    }
    $('pg-gen-btn')?.addEventListener('click', runPassGen);
    $('pg-dice-btn')?.addEventListener('click', () => {
      const res = AuthVaultLab.generateDicewarePassphrase({ words: 6, separator: '-', capitalize: true, includeNumber: true });
      $('pg-output').value = res.passphrase;
      $('pg-entropy-label').textContent = `Diceware Passphrase: ~${res.entropyBits} bits (${res.wordCount} words + 3-digit salt)`;
    });
    $('pg-copy-btn')?.addEventListener('click', () => {
      if ($('pg-output').value) { navigator.clipboard.writeText($('pg-output').value); showToast('Copied generated secret!', 'success'); }
    });
    runPassGen();

    // Local AES-256-GCM Encrypted Credential Vault
    const VAULT_STORAGE_KEY = 'kryptos_encrypted_vault_v1';
    let unlockedMaster = null;
    let vaultEntries = [];

    function renderVaultEntries() {
      const list = $('lv-list');
      if (!vaultEntries.length) {
        list.innerHTML = '<div class="char-count" style="padding:12px 0">No saved credentials yet.</div>';
        return;
      }
      list.innerHTML = vaultEntries.map(item => `
        <div class="history-item" style="grid-template-columns:1fr auto">
          <div class="history-preview">
            <span class="history-output-preview">${escapeHtml(item.title)} (${escapeHtml(item.username || 'no user')})</span>
            <span class="history-input-preview">••••••••••••</span>
          </div>
          <div class="panel-actions">
            <button type="button" class="mini-btn" data-lv-copy="${item.id}" title="Copy Password">📋</button>
            <button type="button" class="mini-btn" data-lv-del="${item.id}" title="Delete">✕</button>
          </div>
        </div>`).join('');
    }

    async function persistVault() {
      const sealed = await AuthVaultLab.sealVault(vaultEntries, unlockedMaster);
      localStorage.setItem(VAULT_STORAGE_KEY, sealed);
    }

    $('lv-unlock-btn')?.addEventListener('click', async () => {
      const master = $('lv-master').value;
      const st = $('lv-status');
      if (!master) { showToast('Enter a master passphrase', 'error'); return; }
      const existing = localStorage.getItem(VAULT_STORAGE_KEY);
      try {
        vaultEntries = existing ? await AuthVaultLab.openVault(existing, master) : [];
        unlockedMaster = master;
        $('lv-body').style.display = 'flex';
        $('lv-lock-btn').style.display = 'inline-block';
        $('lv-unlock-btn').style.display = 'none';
        $('lv-master').disabled = true;
        renderVaultEntries();
        st.className = 'mc-file-status ok';
        st.textContent = existing
          ? `Vault unlocked (${vaultEntries.length} encrypted entries verified via AES-256-GCM).`
          : 'New local AES-256-GCM vault initialized. Add an entry to seal it.';
        showToast('Credential vault unlocked!', 'success');
      } catch {
        st.className = 'mc-file-status err';
        st.textContent = 'Authentication failed: wrong master passphrase.';
        showToast('Wrong master passphrase', 'error');
      }
    });

    $('lv-lock-btn')?.addEventListener('click', () => {
      unlockedMaster = null;
      vaultEntries = [];
      $('lv-body').style.display = 'none';
      $('lv-lock-btn').style.display = 'none';
      $('lv-unlock-btn').style.display = 'inline-block';
      $('lv-master').disabled = false;
      $('lv-master').value = '';
      $('lv-list').innerHTML = '';
      $('lv-status').className = 'mc-file-status';
      $('lv-status').textContent = 'Vault locked and cleared from memory.';
      showToast('Vault locked', 'info');
    });

    $('lv-use-gen')?.addEventListener('click', () => {
      if ($('pg-output').value) $('lv-pass').value = $('pg-output').value;
    });

    $('lv-add-btn')?.addEventListener('click', async () => {
      if (!unlockedMaster) return;
      const title = $('lv-title').value.trim();
      const username = $('lv-user').value.trim();
      const password = $('lv-pass').value;
      if (!title || !password) { showToast('Enter service title and password', 'error'); return; }
      vaultEntries.unshift({ id: String(Date.now()), title, username, password });
      await persistVault();
      $('lv-title').value = ''; $('lv-user').value = ''; $('lv-pass').value = '';
      renderVaultEntries();
      $('lv-status').textContent = `Saved & sealed ${vaultEntries.length} entry(ies) with AES-256-GCM.`;
      showToast('Credential encrypted & saved locally!', 'success');
    });

    $('lv-list')?.addEventListener('click', async e => {
      const copyBtn = e.target.closest('[data-lv-copy]');
      if (copyBtn) {
        const found = vaultEntries.find(x => x.id === copyBtn.dataset.lvCopy);
        if (found) { navigator.clipboard.writeText(found.password); showToast(`Copied password for ${found.title}`, 'success'); }
        return;
      }
      const delBtn = e.target.closest('[data-lv-del]');
      if (delBtn) {
        vaultEntries = vaultEntries.filter(x => x.id !== delBtn.dataset.lvDel);
        await persistVault();
        renderVaultEntries();
        showToast('Entry removed and vault re-sealed', 'info');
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
      { icon: '🔑', title: 'PKI Keypair Generator (RSA, ECDSA, Ed25519, X25519)', cat: 'PKI', run: () => navigateToSection('pki') },
      { icon: '📜', title: 'X.509 Certificate & SSH Key Inspector', cat: 'PKI', run: () => { navigateToSection('pki'); document.querySelector('#pki-mode-tabs .cat-btn[data-pki-mode="inspect"]')?.click(); } },
      { icon: '🎫', title: 'JWT Debugger, Verifier & Weak-Secret Auditor', cat: 'Tokens', run: () => navigateToSection('tokens') },
      { icon: '🗜️', title: 'Gzip / Deflate Compression Streams', cat: 'Tokens', run: () => { navigateToSection('tokens'); document.querySelector('#tok-mode-tabs .cat-btn[data-tok-mode="gzip"]')?.click(); } },
      { icon: '🧪', title: 'CyberChef-Style Recipe Pipeline Builder', cat: 'Recipe', run: () => navigateToSection('recipe') },
      { icon: '🪄', title: 'Recursive Magic Auto-Unwrapper (BFS)', cat: 'Recipe', run: () => { navigateToSection('recipe'); document.querySelector('#rec-mode-tabs .cat-btn[data-rec-mode="magic"]')?.click(); } },
      { icon: '📊', title: 'Statistical Cryptanalysis & Auto-Detect', cat: 'Section', run: () => navigateToSection('analysis') },
      { icon: '🔑', title: 'Cryptographic Hashing (SHA-2, MD5, CRC-32)', cat: 'Section', run: () => navigateToSection('hash') },
      { icon: '💥', title: 'Universal Brute-Force Engine', cat: 'Section', run: () => navigateToSection('bruteforce') },
      { icon: '🧠', title: 'Keyless Cryptanalysis (Vigenère, XOR, Annealing)', cat: 'Phase 5', run: () => { navigateToSection('bruteforce'); document.querySelector('#bf-mode-tabs .cat-btn[data-bf-mode="keyless"]')?.click(); } },
      { icon: '⚡', title: 'Web Worker Hash Wordlist Cracker', cat: 'Phase 5', run: () => { navigateToSection('bruteforce'); document.querySelector('#bf-mode-tabs .cat-btn[data-bf-mode="hashcrack"]')?.click(); } },
      { icon: '🖼️', title: 'PNG LSB Steganography (AES-GCM Optional)', cat: 'Forensics', run: () => navigateToSection('forensics') },
      { icon: '🔬', title: 'Image Bit-Plane Visualizer (LSB → MSB)', cat: 'Forensics', run: () => { navigateToSection('forensics'); document.querySelector('#for-mode-tabs .cat-btn[data-for-mode="bitplane"]')?.click(); } },
      { icon: '🧬', title: 'Binary Hex Dump, Magic-Byte & Entropy Heatmap', cat: 'Forensics', run: () => { navigateToSection('forensics'); document.querySelector('#for-mode-tabs .cat-btn[data-for-mode="hex"]')?.click(); } },
      { icon: '🧩', title: 'Shamir Secret Sharing (GF256 K-of-N)', cat: 'Vault', run: () => navigateToSection('vault') },
      { icon: '🌱', title: 'BIP-39 Mnemonic Seed & BIP-32 Root Lab', cat: 'Vault', run: () => { navigateToSection('vault'); document.querySelector('#vault-mode-tabs .cat-btn[data-vault-mode="bip39"]')?.click(); } },
      { icon: '⏱️', title: 'TOTP 2FA Live Authenticator (RFC 6238)', cat: 'Vault', run: () => { navigateToSection('vault'); document.querySelector('#vault-mode-tabs .cat-btn[data-vault-mode="totp"]')?.click(); } },
      { icon: '🔐', title: 'Password Generator & AES-256-GCM Local Vault', cat: 'Vault', run: () => { navigateToSection('vault'); document.querySelector('#vault-mode-tabs .cat-btn[data-vault-mode="passlab"]')?.click(); } },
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
