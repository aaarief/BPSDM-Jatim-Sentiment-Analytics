(() => {
  'use strict';

  const CSV_PATH = './bpsdm_gemini_sentiment_results.csv';
  const META_PATH = './meta.json';
  const ALL_VIDEOS_VALUE = '__ALL__';

  const SENTIMENT_COLORS = {
    'Positive': '#98c379',
    'Negative': '#e06c75',
    'Neutral - Discussion': '#abb2bf',
    'Attendance / Greeting': '#e5c07b',
  };

  const SENTIMENT_ORDER = [
    'Positive',
    'Negative',
    'Neutral - Discussion',
    'Attendance / Greeting',
  ];

  const INDONESIAN_STOPWORDS = new Set([
    'yang', 'di', 'dan', 'ke', 'dari', 'ini', 'itu', 'ada', 'untuk', 'with', 'dengan', 'saya', 'kami',
    'kita', 'pak', 'bu', 'ya', 'kok', 'aja', 'saja', 'juga', 'lah', 'kah', 'pun', 'adalah',
    'bisa', 'akan', 'tidak', 'ga', 'gak', 'bukan', 'tapi', 'namun', 'oleh', 'karena', 'sehingga',
    'sudah', 'telah', 'belum', 'sedang', 'dalam', 'pada', 'atau', 'serta', 'jika',
    'kalau', 'maka', 'tentang', 'seperti', 'kamu', 'dia', 'mereka', 'siap', 'selamat', 'pagi',
    'salam', 'assalamualaikum', 'hadir', 'mengikuti', 'nyimak', 'absen', 'presensi', 'link',
    'sertifikat', 'dinas', 'prov', 'kab', 'kec', 'masuk', 'terima', 'kasih', 'terimakasih',
    'mohon', 'ijin', 'izin', 'info', 'mase', 'mbak', 'bang', 'kak',
  ]);

  const I18N = {
    id: {
      title: 'Dashboard Analisis Sentimen Live Chat YouTube',
      subtitle: 'BPSDM Provinsi Jawa Timur',
      updatedPrefix: 'Data diperbarui otomatis pada:',
      statusTitle: 'Status Sistem',
      lastSync: 'Sinkronisasi ETL Terakhir',
      schedule: 'Diperbarui setiap Kamis pukul 13:00 WIB',
      sourcePill: 'CSV Statis (Otomatis via GitHub)',
      selectWebinar: 'Pilih Video Webinar',
      allVideos: 'Semua Video',
      filterSpam: 'Saring Spam Absen / Salam',
      metadataHeader: 'Metadata Webinar Terproses',
      openYt: 'Buka YouTube',
      loading: 'Memuat data sentimen...',
      kpiHeader: 'Indikator Kinerja Utama (KPI)',
      kpi1Label: 'Total Diskusi Aktif',
      kpi1Help: 'Jumlah baris chat aktif (tidak termasuk spam absen/salam) yang berhasil diproses.',
      kpiPresentLabel: 'Presensi / Salam',
      kpiPresentHelp: 'Jumlah baris chat yang diidentifikasi sebagai absen presensi atau salam formal.',
      kpi2Label: 'Kepuasan Aparatur',
      kpi2Help: 'Persentase chat berkategori Positif (kepuasan, pujian, atau apresiasi) dari total diskusi aktif.',
      kpi3Label: 'Tingkat Keluhan',
      kpi3Help: 'Persentase chat berkategori Negatif (masalah teknis, keluhan, atau kendala pendaftaran) dari total diskusi aktif.',
      chartsHeader: 'Distribusi & Tren Sentimen',
      donutHeader: 'Komposisi Sentimen (Keseluruhan)',
      barHeader: 'Perbandingan Porsi Sentimen per Webinar',
      barY: 'Porsi Persentase (%)',
      timelineHeader: 'Tren Sentimen Linimasa Webinar (Jendela 5 Menit)',
      timelineToggle: 'Isolasikan dan tampilkan hanya linimasa Sentimen Negatif (Keluhan)',
      timelineX: 'Waktu Berjalan Webinar (Menit)',
      timelineY: 'Jumlah Pesan',
      noData: 'Data tidak tersedia untuk pilihan ini.',
      ppidHeader: 'Analisis Keluhan & Aksi Tindak Lanjut',
      obstaclesHeader: 'Kata Kunci / Hambatan Utama pada Sentimen Negatif',
      noNegatives: 'Tidak ada keluhan yang ditemukan untuk pilihan ini!',
      notEnoughKeywords: 'Volume kata kunci tidak cukup untuk dianalisis.',
      urgentTableHeader: 'Tabel Keluhan dan Masukan',
      noComplaintsSuccess: 'Tidak ada keluhan yang membutuhkan perhatian.',
      searchHeader: 'Cari Riwayat Percakapan',
      searchLabel: "Masukkan kata kunci untuk mencari database chat (contoh: 'suara', 'materi', 'pemateri'):",
      searchPlaceholder: 'Cari pesan atau username...',
      rowsSuffix: 'baris',
      colTime: 'Waktu',
      colUser: 'Nama Pengguna',
      colMsg: 'Pesan',
      colSent: 'Sentimen',
      colTitle: 'Judul Video',
      neutralWarning:
        'Semua komentar saat ini berlabel <strong>Diskusi Netral</strong>. Ini biasanya menandakan proses klasifikasi Gemini API pada run ETL terakhir gagal atau memakai model lama. Jalankan ulang pipeline ETL setelah memastikan <code>GEMINI_API_KEY</code> aktif.',
      loadError: 'Gagal memuat file data CSV. Pastikan <code>bpsdm_gemini_sentiment_results.csv</code> tersedia di repository.',
      sentLabels: {
        'Positive': 'Positif',
        'Negative': 'Negatif',
        'Neutral - Discussion': 'Diskusi Netral',
        'Attendance / Greeting': 'Presensi / Salam',
      },
      locale: 'id-ID',
    },
    en: {
      title: 'YouTube Live Chat Sentiment Dashboard',
      subtitle: 'BPSDM Provinsi Jawa Timur',
      updatedPrefix: 'Data automatically updated on:',
      statusTitle: 'System Status',
      lastSync: 'Last ETL Sync',
      schedule: 'Updated every Thursday at 13:00 WIB',
      sourcePill: 'Static CSV (Auto-synced via GitHub)',
      selectWebinar: 'Select Webinar Video',
      allVideos: 'All Videos',
      filterSpam: 'Filter Out Attendance Spam',
      metadataHeader: 'Processed Webinar Metadata',
      openYt: 'Open YouTube',
      loading: 'Loading sentiment data...',
      kpiHeader: 'Key Performance Indicators (KPIs)',
      kpi1Label: 'Total Active Chats',
      kpi1Help: 'Total number of active chat lines (excluding attendance/greetings spam) processed.',
      kpiPresentLabel: 'Attendance / Greeting',
      kpiPresentHelp: 'Total number of chat entries identified as attendance check-ins or formal greetings.',
      kpi2Label: 'Apparatus Satisfaction Rate',
      kpi2Help: 'Percentage of chats classified as Positive (satisfaction, praise, or appreciation) out of active chats.',
      kpi3Label: 'Complaint Rate',
      kpi3Help: 'Percentage of chats classified as Negative (technical issues, complaints, or registration problems) out of active chats.',
      chartsHeader: 'Sentiment Distribution & Trend Charts',
      donutHeader: 'Sentiment Composition (Overall)',
      barHeader: 'Sentiment Portion Comparison per Webinar',
      barY: 'Percentage Portion (%)',
      timelineHeader: 'Webinar Timeline Sentiment Trend (5-Minute Windows)',
      timelineToggle: 'Isolate and display only Negative Sentiment (Complaints) timeline',
      timelineX: 'Webinar Elapsed Time (Minutes)',
      timelineY: 'Message Count',
      noData: 'No data available for the active selection.',
      ppidHeader: 'Complaint Analysis & Action Portal',
      obstaclesHeader: 'Top Obstacles / Keywords in Negative Sentiment',
      noNegatives: 'No negative feedback found for this selection!',
      notEnoughKeywords: 'Not enough keyword volume to parse obstacles.',
      urgentTableHeader: 'Complaints & Feedback Table',
      noComplaintsSuccess: 'No complaints require attention.',
      searchHeader: 'Search Conversational Records',
      searchLabel: "Enter keywords to search chat database (e.g. 'suara', 'materi', 'pemateri'):",
      searchPlaceholder: 'Search message or username...',
      rowsSuffix: 'rows',
      colTime: 'Timestamp',
      colUser: 'Username',
      colMsg: 'Message',
      colSent: 'Sentiment',
      colTitle: 'Video Title',
      neutralWarning:
        'All comments are currently labeled <strong>Neutral - Discussion</strong>. This usually indicates that the Gemini API classification failed or hit a deprecated model on the last ETL run. Re-run the ETL pipeline after verifying your <code>GEMINI_API_KEY</code> is active.',
      loadError: 'Failed to load CSV dataset. Ensure <code>bpsdm_gemini_sentiment_results.csv</code> exists in the repository.',
      sentLabels: {
        'Positive': 'Positive',
        'Negative': 'Negative',
        'Neutral - Discussion': 'Neutral - Discussion',
        'Attendance / Greeting': 'Attendance / Greeting',
      },
      locale: 'en-US',
    },
  };

  const state = {
    lang: 'id',
    rows: [],
    lastUpdatedDate: null,
    selectedWebinar: ALL_VIDEOS_VALUE,
    filterSpam: true,
    isolateNegative: false,
    searchQuery: '',
    currentSearchRows: [],
    charts: {
      donut: null,
      bar: null,
      timeline: null,
      keywords: null,
    },
  };

  const $ = (id) => document.getElementById(id);

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * RFC-4180 compliant CSV parser (handles quoted fields, escaped quotes,
   * commas and newlines inside quotes, and optional UTF-8 BOM).
   */
  function parseCSV(text) {
    const clean = text.replace(/^\uFEFF/, '');
    const records = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i += 1) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"') {
          if (clean[i + 1] === '"') {
            field += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        if (clean[i + 1] === '\n') i += 1;
        row.push(field);
        field = '';
        if (row.length > 1 || row[0] !== '') records.push(row);
        row = [];
      } else if (ch === '\n') {
        row.push(field);
        field = '';
        if (row.length > 1 || row[0] !== '') records.push(row);
        row = [];
      } else {
        field += ch;
      }
    }

    if (field.length > 0 || row.length > 0) {
      row.push(field);
      if (row.length > 1 || row[0] !== '') records.push(row);
    }

    if (records.length === 0) return [];
    const headers = records[0].map((h) => h.trim());
    return records.slice(1).map((cols) => {
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = cols[idx] !== undefined ? cols[idx] : '';
      });
      return normalizeRow(obj);
    });
  }

  function normalizeSentiment(raw) {
    const norm = String(raw || '').trim().toLowerCase();
    if (norm === 'positive') return 'Positive';
    if (norm === 'negative') return 'Negative';
    if (norm === 'attendance / greeting' || norm.includes('attendance') || norm.includes('greeting')) {
      return 'Attendance / Greeting';
    }
    return 'Neutral - Discussion';
  }

  function normalizeRow(obj) {
    const waktuNum = Number(obj.Waktu);
    return {
      Waktu: Number.isFinite(waktuNum) && waktuNum >= 0 ? waktuNum : 0,
      Username: obj.Username || 'Unknown',
      Pesan: obj.Pesan || '',
      Sentiment: normalizeSentiment(obj.Sentiment),
      'Video ID': obj['Video ID'] || 'Unknown',
      'Video Title': obj['Video Title'] || 'Webinar Live Chat',
    };
  }

  function formatTimeOffset(seconds) {
    const val = Math.max(0, Math.floor(Number(seconds) || 0));
    const mins = Math.floor(val / 60);
    const secs = val % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function simplifyTitle(title) {
    const match = String(title).match(/(ASN Belajar Seri \d+)\s*\|\s*(\d{4})/i);
    if (match) return `${match[1]} ${match[2]}`;
    if (String(title).includes('|')) {
      const parts = String(title).split('|');
      const series = parts[0].trim();
      const yearMatch = (parts[1] || '').match(/\b\d{4}\b/);
      return yearMatch ? `${series} ${yearMatch[0]}` : series;
    }
    return String(title);
  }

  function getWordFrequencies(messages) {
    const counts = new Map();
    messages.forEach((msg) => {
      const tokens = String(msg).toLowerCase().match(/[\p{L}\p{N}_]+/gu) || [];
      tokens.forEach((token) => {
        if (token.length > 2 && !INDONESIAN_STOPWORDS.has(token)) {
          counts.set(token, (counts.get(token) || 0) + 1);
        }
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15);
  }

  function formatWIBDate(date, lang) {
    if (!date || Number.isNaN(date.getTime())) return '—';
    const dtf = new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', {
      timeZone: 'Asia/Jakarta',
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return `${dtf.format(date)} WIB`;
  }

  function getFallbackLastThursday() {
    const now = new Date();
    // Compute current time shifted to WIB (+07:00)
    const wibMs = now.getTime() + 7 * 3600 * 1000;
    const wib = new Date(wibMs);
    const day = wib.getUTCDay(); // 4 = Thursday
    let diff = (day - 4 + 7) % 7;
    if (day === 4 && wib.getUTCHours() < 13) diff = 7;
    wib.setUTCDate(wib.getUTCDate() - diff);
    wib.setUTCHours(13, 0, 0, 0);
    return new Date(wib.getTime() - 7 * 3600 * 1000);
  }

  function sentimentPillClass(canonical) {
    if (canonical === 'Positive') return 'pill-pos';
    if (canonical === 'Negative') return 'pill-neg';
    if (canonical === 'Attendance / Greeting') return 'pill-att';
    return 'pill-neu';
  }

  function destroyChart(key) {
    if (state.charts[key]) {
      state.charts[key].destroy();
      state.charts[key] = null;
    }
  }

  function applyStaticTranslations() {
    const t = I18N[state.lang];
    document.documentElement.lang = state.lang;
    $('txtTitle').textContent = t.title;
    $('txtSubtitle').textContent = t.subtitle;
    $('txtUpdatedPrefix').textContent = t.updatedPrefix;
    $('txtStatusTitle').textContent = t.statusTitle;
    $('txtLastSyncLabel').textContent = t.lastSync;
    $('txtSchedule').textContent = t.schedule;
    $('dataSourcePill').textContent = t.sourcePill;
    $('txtSelectWebinar').textContent = t.selectWebinar;
    $('txtFilterSpam').textContent = t.filterSpam;
    $('txtMetadataHeader').textContent = t.metadataHeader;
    $('txtLoading').textContent = t.loading;
    $('txtKpiHeader').textContent = t.kpiHeader;
    $('txtKpi1Label').textContent = t.kpi1Label;
    $('helpKpi1').title = t.kpi1Help;
    $('txtKpiPresentLabel').textContent = t.kpiPresentLabel;
    $('helpKpiPresent').title = t.kpiPresentHelp;
    $('txtKpi2Label').textContent = t.kpi2Label;
    $('helpKpi2').title = t.kpi2Help;
    $('txtKpi3Label').textContent = t.kpi3Label;
    $('helpKpi3').title = t.kpi3Help;
    $('txtChartsHeader').textContent = t.chartsHeader;
    $('txtDonutHeader').textContent = t.donutHeader;
    $('txtBarHeader').textContent = t.barHeader;
    $('txtTimelineHeader').textContent = t.timelineHeader;
    $('txtTimelineToggle').textContent = t.timelineToggle;
    $('txtPpidHeader').textContent = t.ppidHeader;
    $('txtObstaclesHeader').textContent = t.obstaclesHeader;
    $('txtUrgentTableHeader').textContent = t.urgentTableHeader;
    $('txtSearchHeader').textContent = t.searchHeader;
    $('txtSearchLabel').textContent = t.searchLabel;
    $('searchInput').placeholder = t.searchPlaceholder;
    $('thNegTime').textContent = t.colTime;
    $('thNegUser').textContent = t.colUser;
    $('thNegMsg').textContent = t.colMsg;
    $('thNegTitle').textContent = t.colTitle;
    $('thAllTime').textContent = t.colTime;
    $('thAllUser').textContent = t.colUser;
    $('thAllMsg').textContent = t.colMsg;
    $('thAllSent').textContent = t.colSent;
    $('thAllTitle').textContent = t.colTitle;

    const formattedDate = formatWIBDate(state.lastUpdatedDate, state.lang);
    $('lastSyncValue').textContent = formattedDate;
    $('lastUpdatedMain').textContent = formattedDate;

    // Update "All Videos" option label without losing selection
    const allOption = $('webinarSelect').querySelector(`option[value="${ALL_VIDEOS_VALUE}"]`);
    if (allOption) allOption.textContent = t.allVideos;
  }

  function populateWebinarSidebar() {
    const t = I18N[state.lang];
    const uniqueTitles = [];
    const metaMap = new Map();

    state.rows.forEach((r) => {
      const title = r['Video Title'];
      if (!metaMap.has(title)) {
        metaMap.set(title, r['Video ID']);
        uniqueTitles.push(title);
      }
    });

    const select = $('webinarSelect');
    const prevValue = state.selectedWebinar;
    select.innerHTML = `<option value="${ALL_VIDEOS_VALUE}">${escapeHtml(t.allVideos)}</option>`;
    uniqueTitles.forEach((title) => {
      const opt = document.createElement('option');
      opt.value = title;
      opt.textContent = title;
      select.appendChild(opt);
    });
    select.value = uniqueTitles.includes(prevValue) ? prevValue : ALL_VIDEOS_VALUE;
    state.selectedWebinar = select.value;

    const metaList = $('webinarMetaList');
    metaList.innerHTML = uniqueTitles.slice(0, 3).map((title) => {
      const id = metaMap.get(title);
      const shortTitle = title.length > 56 ? `${title.slice(0, 56)}…` : title;
      const ytUrl = `https://youtube.com/watch?v=${encodeURIComponent(id)}`;
      return `
        <div class="meta-item">
          <div class="meta-title">${escapeHtml(shortTitle)}</div>
          <div class="meta-sub">
            <code>${escapeHtml(id)}</code>
            <a href="${ytUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(t.openYt)} ↗</a>
          </div>
        </div>`;
    }).join('');
  }

  function renderDonut(filteredRows) {
    const t = I18N[state.lang];
    const canvas = $('donutChart');
    const empty = $('donutEmpty');
    destroyChart('donut');

    if (filteredRows.length === 0 || typeof Chart === 'undefined') {
      canvas.classList.add('hidden');
      empty.classList.remove('hidden');
      empty.textContent = t.noData;
      return;
    }

    canvas.classList.remove('hidden');
    empty.classList.add('hidden');

    const counts = new Map();
    SENTIMENT_ORDER.forEach((s) => counts.set(s, 0));
    filteredRows.forEach((r) => counts.set(r.Sentiment, (counts.get(r.Sentiment) || 0) + 1));

    const activeKeys = SENTIMENT_ORDER.filter((s) => counts.get(s) > 0);
    const total = filteredRows.length;

    const percentPlugin = {
      id: 'slicePercentLabels',
      afterDatasetsDraw(chart) {
        const { ctx } = chart;
        const meta = chart.getDatasetMeta(0);
        ctx.save();
        ctx.fillStyle = '#0b0c10';
        ctx.font = '700 13px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        meta.data.forEach((arc, idx) => {
          const val = chart.data.datasets[0].data[idx];
          const pct = (val / total) * 100;
          if (pct >= 6) {
            const pos = arc.tooltipPosition();
            ctx.fillText(`${pct.toFixed(1)}%`, pos.x, pos.y);
          }
        });
        ctx.restore();
      },
    };

    state.charts.donut = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: activeKeys.map((k) => t.sentLabels[k]),
        datasets: [{
          data: activeKeys.map((k) => counts.get(k)),
          backgroundColor: activeKeys.map((k) => SENTIMENT_COLORS[k]),
          borderColor: '#12131c',
          borderWidth: 2,
          hoverOffset: 8,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '52%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#d6dcf5', padding: 14, usePointStyle: true, font: { size: 12 } },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const v = ctx.parsed;
                return ` ${ctx.label}: ${v.toLocaleString(t.locale)} (${((v / total) * 100).toFixed(1)}%)`;
              },
            },
          },
        },
      },
      plugins: [percentPlugin],
    });
  }

  function renderComparisonBar(filteredRows) {
    const t = I18N[state.lang];
    const canvas = $('barChart');
    const empty = $('barEmpty');
    destroyChart('bar');

    if (filteredRows.length === 0 || typeof Chart === 'undefined') {
      canvas.classList.add('hidden');
      empty.classList.remove('hidden');
      empty.textContent = t.noData;
      return;
    }

    canvas.classList.remove('hidden');
    empty.classList.add('hidden');

    const byVideo = new Map();
    filteredRows.forEach((r) => {
      const label = simplifyTitle(r['Video Title']);
      if (!byVideo.has(label)) byVideo.set(label, { total: 0, counts: {} });
      const entry = byVideo.get(label);
      entry.total += 1;
      entry.counts[r.Sentiment] = (entry.counts[r.Sentiment] || 0) + 1;
    });

    const videoLabels = Array.from(byVideo.keys());
    const presentSentiments = SENTIMENT_ORDER.filter((s) =>
      videoLabels.some((vl) => (byVideo.get(vl).counts[s] || 0) > 0),
    );

    state.charts.bar = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: videoLabels,
        datasets: presentSentiments.map((s) => ({
          label: t.sentLabels[s],
          data: videoLabels.map((vl) => {
            const entry = byVideo.get(vl);
            return Number((((entry.counts[s] || 0) / entry.total) * 100).toFixed(1));
          }),
          backgroundColor: SENTIMENT_COLORS[s],
          borderRadius: 6,
          maxBarThickness: 38,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#d6dcf5', font: { size: 12 } },
          },
          y: {
            beginAtZero: true,
            max: 100,
            title: { display: true, text: t.barY, color: '#9aa2c4', font: { size: 12 } },
            grid: { color: '#222533' },
            ticks: { color: '#9aa2c4', callback: (v) => `${v}%` },
          },
        },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#d6dcf5', padding: 12, usePointStyle: true, font: { size: 12 } },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${ctx.dataset.label}: ${ctx.parsed.y.toFixed(1)}%`,
            },
          },
        },
      },
    });
  }

  function renderTimeline(filteredRows) {
    const t = I18N[state.lang];
    const canvas = $('timelineChart');
    const empty = $('timelineEmpty');
    destroyChart('timeline');

    const activeRows = state.isolateNegative
      ? filteredRows.filter((r) => r.Sentiment === 'Negative')
      : filteredRows;

    if (activeRows.length === 0 || typeof Chart === 'undefined') {
      canvas.classList.add('hidden');
      empty.classList.remove('hidden');
      empty.textContent = state.isolateNegative ? t.noNegatives : t.noData;
      return;
    }

    canvas.classList.remove('hidden');
    empty.classList.add('hidden');

    const bucketMap = new Map();
    activeRows.forEach((r) => {
      const minute = Math.floor(r.Waktu / 300) * 5;
      if (!bucketMap.has(minute)) bucketMap.set(minute, {});
      const entry = bucketMap.get(minute);
      entry[r.Sentiment] = (entry[r.Sentiment] || 0) + 1;
    });

    const minutes = Array.from(bucketMap.keys()).sort((a, b) => a - b);
    const seriesKeys = state.isolateNegative
      ? ['Negative']
      : SENTIMENT_ORDER.filter((s) => activeRows.some((r) => r.Sentiment === s));

    state.charts.timeline = new Chart(canvas, {
      type: 'line',
      data: {
        labels: minutes.map((m) => `${m}m`),
        datasets: seriesKeys.map((s) => ({
          label: t.sentLabels[s],
          data: minutes.map((m) => (bucketMap.get(m)[s] || 0)),
          borderColor: SENTIMENT_COLORS[s],
          backgroundColor: `${SENTIMENT_COLORS[s]}26`,
          pointBackgroundColor: SENTIMENT_COLORS[s],
          pointRadius: 3.5,
          pointHoverRadius: 5.5,
          borderWidth: 2.2,
          tension: 0.25,
          fill: state.isolateNegative,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: {
            title: { display: true, text: t.timelineX, color: '#9aa2c4', font: { size: 12 } },
            grid: { color: '#222533' },
            ticks: { color: '#9aa2c4' },
          },
          y: {
            beginAtZero: true,
            title: { display: true, text: t.timelineY, color: '#9aa2c4', font: { size: 12 } },
            grid: { color: '#222533' },
            ticks: { color: '#9aa2c4', precision: 0 },
          },
        },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#d6dcf5', padding: 12, usePointStyle: true, font: { size: 12 } },
          },
        },
      },
    });
  }

  function renderComplaintSection(filteredRows) {
    const t = I18N[state.lang];
    const negativeRows = filteredRows.filter((r) => r.Sentiment === 'Negative');

    // Keywords horizontal bar chart
    const canvas = $('keywordsChart');
    const kwEmpty = $('keywordsEmpty');
    destroyChart('keywords');

    if (negativeRows.length === 0) {
      canvas.classList.add('hidden');
      kwEmpty.classList.remove('hidden');
      kwEmpty.textContent = t.noNegatives;
    } else {
      const topWords = getWordFrequencies(negativeRows.map((r) => r.Pesan));
      if (topWords.length === 0 || typeof Chart === 'undefined') {
        canvas.classList.add('hidden');
        kwEmpty.classList.remove('hidden');
        kwEmpty.textContent = t.notEnoughKeywords;
      } else {
        canvas.classList.remove('hidden');
        kwEmpty.classList.add('hidden');
        state.charts.keywords = new Chart(canvas, {
          type: 'bar',
          data: {
            labels: topWords.map(([w]) => w),
            datasets: [{
              label: t.timelineY,
              data: topWords.map(([, c]) => c),
              backgroundColor: topWords.map((_, idx) => {
                const alpha = Math.max(0.38, 0.95 - idx * 0.04);
                return `rgba(224, 108, 117, ${alpha.toFixed(2)})`;
              }),
              borderRadius: 5,
            }],
          },
          options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: {
                beginAtZero: true,
                grid: { color: '#222533' },
                ticks: { color: '#9aa2c4', precision: 0 },
              },
              y: {
                grid: { display: false },
                ticks: { color: '#d6dcf5', font: { size: 12 } },
              },
            },
            plugins: {
              legend: { display: false },
            },
          },
        });
      }
    }

    // Complaints table (top 10)
    const tableWrap = $('complaintsTableWrap');
    const compEmpty = $('complaintsEmpty');
    const tbody = $('complaintsBody');

    if (negativeRows.length === 0) {
      tableWrap.classList.add('hidden');
      compEmpty.classList.remove('hidden');
      compEmpty.textContent = t.noComplaintsSuccess;
      tbody.innerHTML = '';
    } else {
      tableWrap.classList.remove('hidden');
      compEmpty.classList.add('hidden');
      tbody.innerHTML = negativeRows.slice(0, 10).map((r) => `
        <tr>
          <td class="cell-time">${formatTimeOffset(r.Waktu)}</td>
          <td class="cell-user">${escapeHtml(r.Username)}</td>
          <td class="cell-msg">${escapeHtml(r.Pesan)}</td>
          <td class="cell-title">${escapeHtml(simplifyTitle(r['Video Title']))}</td>
        </tr>`).join('');
    }
  }

  function renderSearchTable(filteredRows) {
    const t = I18N[state.lang];
    const query = state.searchQuery.trim().toLowerCase();
    const matched = query
      ? filteredRows.filter((r) =>
          r.Pesan.toLowerCase().includes(query) || r.Username.toLowerCase().includes(query))
      : filteredRows;

    state.currentSearchRows = matched;
    $('searchCountBadge').textContent = `${matched.length.toLocaleString(t.locale)} ${t.rowsSuffix}`;

    const tbody = $('searchBody');
    const empty = $('searchEmpty');

    if (matched.length === 0) {
      tbody.innerHTML = '';
      empty.classList.remove('hidden');
      empty.textContent = t.noData;
      return;
    }

    empty.classList.add('hidden');
    tbody.innerHTML = matched.map((r) => `
      <tr>
        <td class="cell-time">${formatTimeOffset(r.Waktu)}</td>
        <td class="cell-user">${escapeHtml(r.Username)}</td>
        <td class="cell-msg">${escapeHtml(r.Pesan)}</td>
        <td><span class="sentiment-pill ${sentimentPillClass(r.Sentiment)}">${escapeHtml(t.sentLabels[r.Sentiment])}</span></td>
        <td class="cell-title">${escapeHtml(simplifyTitle(r['Video Title']))}</td>
      </tr>`).join('');
  }

  function render() {
    const t = I18N[state.lang];
    applyStaticTranslations();

    const scopedRows = state.selectedWebinar === ALL_VIDEOS_VALUE
      ? state.rows
      : state.rows.filter((r) => r['Video Title'] === state.selectedWebinar);

    const attendanceCount = scopedRows.filter((r) => r.Sentiment === 'Attendance / Greeting').length;
    const filteredRows = state.filterSpam
      ? scopedRows.filter((r) => r.Sentiment !== 'Attendance / Greeting')
      : scopedRows;

    // Warn when 100% of rows are Neutral - Discussion (sign of failed Gemini ETL)
    const neutralOnly = scopedRows.length >= 20 && scopedRows.every((r) => r.Sentiment === 'Neutral - Discussion');
    const warnEl = $('neutralWarning');
    if (neutralOnly) {
      warnEl.innerHTML = `⚠️ ${t.neutralWarning}`;
      warnEl.classList.remove('hidden');
    } else {
      warnEl.classList.add('hidden');
    }

    // KPIs
    const totalActive = filteredRows.length;
    const posCount = filteredRows.filter((r) => r.Sentiment === 'Positive').length;
    const negCount = filteredRows.filter((r) => r.Sentiment === 'Negative').length;
    const posPct = totalActive > 0 ? (posCount / totalActive) * 100 : 0;
    const negPct = totalActive > 0 ? (negCount / totalActive) * 100 : 0;

    $('kpiTotalActive').textContent = totalActive.toLocaleString(t.locale);
    $('kpiAttendance').textContent = attendanceCount.toLocaleString(t.locale);
    $('kpiPositiveRate').textContent = `${posPct.toFixed(1)}%`;
    $('kpiNegativeRate').textContent = `${negPct.toFixed(1)}%`;

    renderDonut(filteredRows);
    renderComparisonBar(filteredRows);
    renderTimeline(filteredRows);
    renderComplaintSection(filteredRows);
    renderSearchTable(filteredRows);
  }

  function exportCurrentCSV() {
    const rows = state.currentSearchRows;
    if (!rows.length) return;
    const headers = ['Waktu', 'Username', 'Pesan', 'Video ID', 'Video Title', 'Sentiment'];
    const esc = (v) => {
      const s = String(v ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [headers.join(',')];
    rows.forEach((r) => lines.push(headers.map((h) => esc(r[h])).join(',')));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bpsdm_sentiment_filtered.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function setupEvents() {
    $('langSelect').addEventListener('change', (e) => {
      state.lang = e.target.value;
      populateWebinarSidebar();
      render();
    });

    $('webinarSelect').addEventListener('change', (e) => {
      state.selectedWebinar = e.target.value;
      render();
    });

    $('filterSpamToggle').addEventListener('change', (e) => {
      state.filterSpam = e.target.checked;
      render();
    });

    $('isolateNegativeToggle').addEventListener('change', (e) => {
      state.isolateNegative = e.target.checked;
      render();
    });

    $('searchInput').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      const scoped = state.selectedWebinar === ALL_VIDEOS_VALUE
        ? state.rows
        : state.rows.filter((r) => r['Video Title'] === state.selectedWebinar);
      const filtered = state.filterSpam
        ? scoped.filter((r) => r.Sentiment !== 'Attendance / Greeting')
        : scoped;
      renderSearchTable(filtered);
    });

    $('exportCsvBtn').addEventListener('click', exportCurrentCSV);

    const sidebar = $('sidebar');
    const overlay = $('sidebarOverlay');
    const openMenu = () => { sidebar.classList.add('open'); overlay.classList.add('open'); };
    const closeMenu = () => { sidebar.classList.remove('open'); overlay.classList.remove('open'); };
    $('menuToggle').addEventListener('click', openMenu);
    $('closeSidebar').addEventListener('click', closeMenu);
    overlay.addEventListener('click', closeMenu);
  }

  async function init() {
    setupEvents();
    applyStaticTranslations();

    try {
      const [csvResp, metaResp] = await Promise.all([
        fetch(CSV_PATH, { cache: 'no-store' }),
        fetch(META_PATH, { cache: 'no-store' }).catch(() => null),
      ]);

      if (!csvResp.ok) throw new Error(`HTTP ${csvResp.status}`);
      const csvText = await csvResp.text();
      state.rows = parseCSV(csvText);

      // Determine last updated timestamp (meta.json -> Last-Modified -> fallback Thursday)
      let parsedDate = null;
      if (metaResp && metaResp.ok) {
        try {
          const meta = await metaResp.json();
          if (meta && meta.updatedAt) parsedDate = new Date(meta.updatedAt);
        } catch {
          // ignore malformed meta.json
        }
      }
      if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
        const lastMod = csvResp.headers.get('Last-Modified');
        if (lastMod) parsedDate = new Date(lastMod);
      }
      if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
        parsedDate = getFallbackLastThursday();
      }
      state.lastUpdatedDate = parsedDate;

      $('loadingState').classList.add('hidden');
      $('dashboardContent').classList.remove('hidden');
      populateWebinarSidebar();
      render();
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
      $('loadingState').classList.add('hidden');
      const errEl = $('errorBanner');
      errEl.innerHTML = `❌ ${I18N[state.lang].loadError}`;
      errEl.classList.remove('hidden');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
