/* AI Teacher — Interactive Lecture Workspace Controller */

const state = {
  projects: [],
  lecture: null,
  currentSlideIndex: 0,
  currentSegmentIndex: 0,
  isPlaying: false,
  isInterrupted: false,
  voiceEnabled: true,
  voiceId: "andrew",
  speechRate: 1.0,
  captionHidden: false,
  chatHistory: [],
  quizAnswers: {},
  draftPlan: null,
  playbackTimer: null,
  subtitleRaf: null,
  activeAudio: null,
  activeAudioOffset: 0,
  activeUtterance: null,
  speakGeneration: 0,
  currentElapsedSec: 0,
  resumeCheckpoint: null,
  timelineModel: null,
  isScrubbing: false,
  audioPlayer: new Audio(),
  ttsCache: new Map(),
};

const el = (id) => document.getElementById(id);

const DOM = {
  appShell: el("appShell"),
  progressFill: el("progressFill"),
  projectSelect: el("projectSelect"),
  outlineToggleBtn: el("outlineToggleBtn"),
  outlineSidebar: el("outlineSidebar"),
  closeOutlineBtn: el("closeOutlineBtn"),
  slideStepper: el("slideStepper"),
  newLectureBtn: el("newLectureBtn"),
  emptyNewBtn: el("emptyNewBtn"),
  headerSlideStatus: el("headerSlideStatus"),
  quizToggleBtn: el("quizToggleBtn"),
  exportMenuBtn: el("exportMenuBtn"),
  exportDropdown: el("exportDropdown"),
  dlPptx: el("dlPptx"),
  dlScript: el("dlScript"),
  dlQuiz: el("dlQuiz"),
  themeToggleBtn: el("themeToggleBtn"),
  themeIconSun: el("themeIconSun"),
  themeIconMoon: el("themeIconMoon"),
  fullscreenBtn: el("fullscreenBtn"),
  fsEnterIcon: el("fsEnterIcon"),
  fsExitIcon: el("fsExitIcon"),
  slideStage: el("slideStage"),
  quizPanel: el("quizPanel"),
  qaDrawer: el("qaDrawer"),
  qaMessages: el("qaMessages"),
  qaSuggestions: el("qaSuggestions"),
  qaContextPill: el("qaContextPill"),
  qaCountBadge: el("qaCountBadge"),
  toggleQaDrawerBtn: el("toggleQaDrawerBtn"),
  closeQaBtn: el("closeQaBtn"),
  resumeFromDrawerBtn: el("resumeFromDrawerBtn"),
  speechBubble: el("speechBubble"),
  teacherStatusLabel: el("teacherStatusLabel"),
  speechText: el("speechText"),
  toggleCaptionBtn: el("toggleCaptionBtn"),
  captionsToggleBtn: el("captionsToggleBtn"),
  timelineRow: el("timelineRow"),
  timelineElapsed: el("timelineElapsed"),
  timelineTotal: el("timelineTotal"),
  lectureTimeline: el("lectureTimeline"),
  timelineChapters: el("timelineChapters"),
  timelineThumb: el("timelineThumb"),
  timelineTooltip: el("timelineTooltip"),
  teacherDock: el("teacherDock"),
  teacherAvatarWrap: el("teacherAvatarWrap"),
  teacherCueLabel: el("teacherCueLabel"),
  prevSlideBtn: el("prevSlideBtn"),
  nextSlideBtn: el("nextSlideBtn"),
  playPauseBtn: el("playPauseBtn"),
  playIcon: el("playIcon"),
  pauseIcon: el("pauseIcon"),
  playPauseLabel: el("playPauseLabel"),
  slideCounter: el("slideCounter"),
  voiceToggleBtn: el("voiceToggleBtn"),
  volOnIcon: el("volOnIcon"),
  volOffIcon: el("volOffIcon"),
  voiceSelect: el("voiceSelect"),
  speedSelect: el("speedSelect"),
  chatForm: el("chatForm"),
  chatInput: el("chatInput"),
  micBtn: el("micBtn"),
  resumeQuickBtn: el("resumeQuickBtn"),
  askBtn: el("askBtn"),
  creatorModal: el("creatorModal"),
  closeModalBtn: el("closeModalBtn"),
  modalStep1: el("modalStep1"),
  modalStep2: el("modalStep2"),
  modalLoading: el("modalLoading"),
  loadingTitle: el("loadingTitle"),
  loadingSubtitle: el("loadingSubtitle"),
  promptInput: el("promptInput"),
  planBtn: el("planBtn"),
  quickGenerateBtn: el("quickGenerateBtn"),
  planTopic: el("planTopic"),
  planAudience: el("planAudience"),
  planDuration: el("planDuration"),
  planStyle: el("planStyle"),
  planSlides: el("planSlides"),
  planFolder: el("planFolder"),
  planGoals: el("planGoals"),
  refineFeedback: el("refineFeedback"),
  refineBtn: el("refineBtn"),
  backToStep1Btn: el("backToStep1Btn"),
  generateBtn: el("generateBtn"),
};

const CUE_LABELS = {
  welcoming: "Welcoming",
  explaining: "Explaining",
  pointing: "Referencing slide",
  thinking: "Reflecting",
  cautious: "Noting pitfall",
  dramatic: "Key point",
  answering: "Answering",
  celebrating: "Complete",
  excited: "Key insight",
};

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderSafeMarkdown(rawText) {
  const lines = String(rawText ?? "").split(/\r?\n/);
  let html = "";
  let inList = false;

  const inlineFmt = (line) =>
    escapeHtml(line)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>");

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) { html += "</ul>"; inList = false; }
      continue;
    }
    if (/^#{1,4}\s+/.test(line)) {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<h4>${inlineFmt(line.replace(/^#{1,4}\s+/, ""))}</h4>`;
    } else if (/^[-*•]\s+/.test(line)) {
      if (!inList) { html += "<ul>"; inList = true; }
      html += `<li>${inlineFmt(line.replace(/^[-*•]\s+/, ""))}</li>`;
    } else {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<p style="margin:4px 0;">${inlineFmt(line)}</p>`;
    }
  }
  if (inList) html += "</ul>";
  return html || escapeHtml(rawText);
}

/* ---------- Theme Management ---------- */

function applyTheme(theme) {
  const next = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  DOM.themeIconSun.classList.toggle("hidden", next !== "dark");
  DOM.themeIconMoon.classList.toggle("hidden", next === "dark");
  try { localStorage.setItem("ai_teacher_theme", next); } catch (_) {}
}

applyTheme((() => {
  try { return localStorage.getItem("ai_teacher_theme") || "dark"; } catch (_) { return "dark"; }
})());

DOM.themeToggleBtn.onclick = () => {
  const current = document.documentElement.dataset.theme || "dark";
  applyTheme(current === "dark" ? "light" : "dark");
};

/* ---------- Teacher Presence, Cues & Lip-Sync ---------- */

function setTeacherState(mode, cue = "explaining", statusText = "") {
  DOM.teacherDock.dataset.state = mode;
  DOM.teacherDock.dataset.cue = cue;
  if (statusText) {
    DOM.teacherStatusLabel.textContent = statusText;
    DOM.teacherCueLabel.textContent = mode === "speaking" ? (CUE_LABELS[cue] || "Explaining") : statusText;
  } else {
    DOM.teacherCueLabel.textContent = CUE_LABELS[cue] || "Ready";
  }
}

function setMouthTalking(talking, energy = 0.7) {
  DOM.teacherDock.classList.toggle("mouth-open", Boolean(talking));
  DOM.teacherDock.style.setProperty("--mouth-scale", talking ? String(energy) : "0.35");
}

function updateVoiceLipSync(subData, elapsedSec) {
  const tokens = subData?.tokens || [];
  let activeWord = null;
  for (let i = 0; i < tokens.length; i += 1) {
    if (elapsedSec >= tokens[i].start && elapsedSec <= tokens[i].end + 0.08) {
      activeWord = tokens[i];
      break;
    }
  }
  if (!activeWord) {
    setMouthTalking(true, 0.35);
    return;
  }
  const progress = (elapsedSec - activeWord.start) / Math.max(0.08, activeWord.end - activeWord.start);
  const syllables = Math.max(1, Math.round(activeWord.text.length / 3));
  const wave = Math.abs(Math.sin(progress * Math.PI * syllables));
  const openness = 0.45 + wave * 1.35;
  setMouthTalking(true, openness.toFixed(2));
}

// Subtle natural idle glance toward the slide
setInterval(() => {
  if (state.isPlaying || DOM.teacherDock.dataset.state !== "idle") return;
  if (Math.random() < 0.4) {
    DOM.teacherDock.classList.add("quirk-glance");
    setTimeout(() => DOM.teacherDock.classList.remove("quirk-glance"), 1400);
  }
}, 6000);

function inferSentenceCue(sentence, fallbackCue = "explaining") {
  const s = String(sentence || "").trim();
  const low = s.toLowerCase();

  if (/\b(pitfall|mistake|avoid|fail|fails|failed|trap|wrong|never|risk|danger|warning|bottleneck|overflow|hallucinat|drift|drifts|error|errors|confus|limit|limits|overrun|costly)\b/.test(low)) {
    return "cautious";
  }
  if (/\?$/.test(s) || /^(why|how|what if|imagine|think of|ask yourself|consider|notice)\b/.test(low)) {
    return "thinking";
  }
  if (/\b(step one|step two|step three|step four|slide|table|example|scenario|notice how|look at|on screen|left|right|compare|versus|diagram)\b/.test(low)) {
    return "pointing";
  }
  if (/\b(congratulations|spot on|nailed it|awesome|brilliant|mastered|well done|magic|aha|bingo)\b/.test(low)) {
    return "celebrating";
  }
  if (/\b(welcome|namaste|hello|today we will|today we're|let's begin|good morning)\b/.test(low)) {
    return "welcoming";
  }
  if (fallbackCue === "dramatic") return "dramatic";
  return "explaining";
}

function buildSentenceTimeline(text, tokens, fallbackCue) {
  const sentences = String(text || "")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (!sentences.length || !tokens.length) {
    return [{ start: 0, cue: inferSentenceCue(text, fallbackCue) }];
  }

  const timeline = [];
  let tokenCursor = 0;
  for (let i = 0; i < sentences.length; i += 1) {
    const sent = sentences[i];
    const wc = sent.split(/\s+/).filter(Boolean).length;
    const tok = tokens[Math.min(tokenCursor, tokens.length - 1)];
    timeline.push({
      start: tok ? tok.start : 0,
      cue: inferSentenceCue(sent, fallbackCue),
      sentence: sent,
    });
    tokenCursor += wc;
  }
  return timeline;
}

function syncCueToTime(timeline, elapsedSec) {
  if (!timeline?.length || !state.isPlaying) return;
  let activeCue = timeline[0].cue;
  for (let i = 0; i < timeline.length; i += 1) {
    if (elapsedSec >= timeline[i].start) activeCue = timeline[i].cue;
    else break;
  }
  if (DOM.teacherDock.dataset.cue !== activeCue) {
    DOM.teacherDock.dataset.cue = activeCue;
    DOM.teacherCueLabel.textContent = CUE_LABELS[activeCue] || "Explaining";
  }
}

const SILENT_WAV_DATA = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

function unlockAudioPlayer() {
  if (state.audioUnlocked) return;
  try {
    const p = state.audioPlayer;
    p.muted = true;
    p.src = SILENT_WAV_DATA;
    const pr = p.play();
    if (pr && typeof pr.then === "function") {
      pr.then(() => {
        p.pause();
        p.muted = !state.voiceEnabled;
        state.audioUnlocked = true;
      }).catch(() => {});
    } else {
      state.audioUnlocked = true;
    }
  } catch (_) {}
}

function stopSpeech() {
  state.speakGeneration += 1;
  clearTimeout(state.playbackTimer);
  state.playbackTimer = null;
  if (state.subtitleRaf) {
    cancelAnimationFrame(state.subtitleRaf);
    state.subtitleRaf = null;
  }
  const player = state.audioPlayer;
  if (player) {
    player.onplay = null;
    player.onended = null;
    player.onerror = null;
    player.pause();
  }
  state.activeAudio = null;
  state.activeAudioOffset = 0;
  setMouthTalking(false);
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  state.activeUtterance = null;
}

/* ---------- Rolling Word-Synced Captions & Neural TTS ---------- */

function buildSubtitleChunks(text, timedWords = null) {
  let tokens = [];
  if (Array.isArray(timedWords) && timedWords.length > 0) {
    tokens = timedWords.map((w) => ({
      text: String(w.text || ""),
      start: Number(w.start || 0),
      end: Number(w.end || 0),
    }));
  } else {
    const rawWords = String(text || "").trim().split(/\s+/).filter(Boolean);
    let cursor = 0;
    tokens = rawWords.map((word) => {
      const dur = Math.max(0.22, word.length * 0.045 + 0.14) / state.speechRate;
      const item = { text: word, start: cursor, end: cursor + dur };
      cursor += dur;
      return item;
    });
  }

  const chunks = [];
  let current = [];
  for (let i = 0; i < tokens.length; i += 1) {
    current.push({ ...tokens[i], globalIdx: i });
    const endsSentence = /[.!?;:]$/.test(tokens[i].text);
    const endsClause = /[,—–-]$/.test(tokens[i].text);
    if (
      current.length >= 8 ||
      (endsSentence && current.length >= 3) ||
      (endsClause && current.length >= 5)
    ) {
      chunks.push(current);
      current = [];
    }
  }
  if (current.length) chunks.push(current);
  return { tokens, chunks };
}

function renderSubtitleAtTime(subData, elapsedSec) {
  const { tokens, chunks } = subData;
  if (!chunks.length) {
    DOM.speechText.textContent = "";
    return;
  }

  let activeGlobalIdx = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    if (elapsedSec >= tokens[i].start) activeGlobalIdx = i;
    else break;
  }

  const activeChunk =
    chunks.find((ch) => activeGlobalIdx >= ch[0].globalIdx && activeGlobalIdx <= ch[ch.length - 1].globalIdx) ||
    chunks[0];

  DOM.speechText.innerHTML = activeChunk
    .map((w) => {
      let cls = "upcoming";
      if (w.globalIdx < activeGlobalIdx) cls = "spoken";
      else if (w.globalIdx === activeGlobalIdx) cls = "current";
      return `<span class="subtitle-word ${cls}">${escapeHtml(w.text)}</span>`;
    })
    .join(" ");
}

function showSpeechBubble(text, statusLabel) {
  if (!text) return;
  const preview = buildSubtitleChunks(text, null);
  renderSubtitleAtTime(preview, 0);
  if (statusLabel) DOM.teacherStatusLabel.textContent = statusLabel;
  if (!state.captionHidden) DOM.speechBubble.classList.remove("hidden");
}

function fetchNeuralTts(text, voiceId) {
  const clean = String(text || "").trim();
  if (!clean || voiceId === "browser") return Promise.resolve(null);
  const key = `${voiceId}::${clean}`;
  if (state.ttsCache.has(key)) return state.ttsCache.get(key);

  const req = fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: clean, voice: voiceId }),
  })
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error("TTS failed"))))
    .catch((err) => {
      state.ttsCache.delete(key);
      throw err;
    });

  state.ttsCache.set(key, req);
  return req;
}

function warmLectureTts(centerSlideIdx = 0) {
  if (!state.lecture || !state.voiceEnabled || state.voiceId === "browser") return;
  const slides = state.lecture.slides || [];
  const texts = [];
  for (let offset = 0; offset < 4; offset += 1) {
    const idx = centerSlideIdx + offset;
    if (idx < slides.length) {
      const segs = getSlideSegments(idx);
      segs.slice(0, offset === 0 ? 3 : 1).forEach((s) => {
        if (s?.spoken_text) texts.push(s.spoken_text);
      });
    }
  }
  if (!texts.length) return;
  fetch("/api/tts/warm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texts, voice: state.voiceId }),
  }).catch(() => {});
  // Also prefetch active slide's first segment directly into browser cache
  const curSeg = getSlideSegments(centerSlideIdx)?.[0];
  if (curSeg?.spoken_text) {
    fetchNeuralTts(curSeg.spoken_text, state.voiceId).catch(() => {});
  }
}

function prefetchUpcomingSegments(slideIdx, segIdx) {
  if (!state.lecture || !state.voiceEnabled || state.voiceId === "browser") return;
  const upcoming = [];
  let sIdx = slideIdx;
  let gIdx = segIdx + 1;
  while (upcoming.length < 3 && sIdx < (state.lecture.slides?.length || 0)) {
    const segs = getSlideSegments(sIdx);
    if (gIdx < segs.length) {
      upcoming.push(segs[gIdx]);
      gIdx += 1;
    } else {
      sIdx += 1;
      gIdx = 0;
    }
  }
  upcoming.forEach((seg) => {
    if (seg?.spoken_text) fetchNeuralTts(seg.spoken_text, state.voiceId).catch(() => {});
  });
}

function speakWithBrowserFallback(cleanText, gen, { onDone, startAtSec = 0, trackLecture = true, baseCue = "explaining" } = {}) {
  const subData = buildSubtitleChunks(cleanText, null);
  const cueTimeline = trackLecture ? buildSentenceTimeline(cleanText, subData.tokens, baseCue) : [];
  renderSubtitleAtTime(subData, startAtSec);
  if (trackLecture) syncCueToTime(cueTimeline, startAtSec);

  const remainingText = (() => {
    if (startAtSec <= 0.1 || !subData.tokens.length) return cleanText;
    const idx = subData.tokens.findIndex((t) => t.start >= startAtSec);
    if (idx <= 0) return idx === -1 ? "" : cleanText;
    return subData.tokens.slice(idx).map((t) => t.text).join(" ");
  })();

  if (state.voiceEnabled && "speechSynthesis" in window && remainingText) {
    const utter = new SpeechSynthesisUtterance(remainingText);
    utter.rate = state.speechRate;
    utter.pitch = 1.02;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => /en/i.test(v.lang) && /(natural|google|aria|guy|jenny|zira|david)/i.test(v.name)) ||
      voices.find((v) => /en/i.test(v.lang));
    if (preferred) utter.voice = preferred;

    let finished = false;
    const t0 = performance.now();
    const tick = () => {
      if (state.speakGeneration !== gen || finished) return;
      const elapsed = startAtSec + (performance.now() - t0) / 1000;
      if (trackLecture) {
        state.currentElapsedSec = elapsed;
        syncCueToTime(cueTimeline, elapsed);
        updateTimelineFromLocalSec(elapsed);
      }
      renderSubtitleAtTime(subData, elapsed);
      updateVoiceLipSync(subData, elapsed);
      state.subtitleRaf = requestAnimationFrame(tick);
    };

    const finishOnce = () => {
      if (finished || state.speakGeneration !== gen) return;
      finished = true;
      if (state.subtitleRaf) cancelAnimationFrame(state.subtitleRaf);
      setMouthTalking(false);
      if (onDone) onDone();
    };

    utter.onstart = () => {
      if (state.speakGeneration !== gen) return;
      setMouthTalking(true);
      state.subtitleRaf = requestAnimationFrame(tick);
    };
    utter.onend = finishOnce;
    utter.onerror = finishOnce;

    state.activeUtterance = utter;
    setMouthTalking(true);
    window.speechSynthesis.speak(utter);

    const estMs = Math.max(3000, (remainingText.split(/\s+/).length / (2.3 * state.speechRate)) * 1000 + 3500);
    state.playbackTimer = setTimeout(() => {
      if (state.speakGeneration === gen && state.activeUtterance === utter && !window.speechSynthesis.speaking) {
        finishOnce();
      }
    }, estMs);
  } else {
    setMouthTalking(true);
    const totalDur = (subData.tokens[subData.tokens.length - 1]?.end || 3);
    const t0 = performance.now();
    const tick = () => {
      if (state.speakGeneration !== gen) return;
      const elapsed = startAtSec + (performance.now() - t0) / 1000;
      if (trackLecture) {
        state.currentElapsedSec = elapsed;
        syncCueToTime(cueTimeline, elapsed);
        updateTimelineFromLocalSec(elapsed);
      }
      renderSubtitleAtTime(subData, elapsed);
      updateVoiceLipSync(subData, elapsed);
      if (elapsed < totalDur) {
        state.subtitleRaf = requestAnimationFrame(tick);
      } else {
        setMouthTalking(false);
        if (onDone) onDone();
      }
    };
    state.subtitleRaf = requestAnimationFrame(tick);
  }
}

async function playAudioPayload(tts, subData, cueTimeline, gen, { startAtSec = 0, timeOffset = 0, trackLecture = true, onDone, onError }) {
  const audio = state.audioPlayer;
  audio.onplay = null;
  audio.onended = null;
  audio.onerror = null;
  audio.pause();
  audio.src = `data:${tts.mime_type || "audio/mpeg"};base64,${tts.audio_base64}`;
  audio.playbackRate = state.speechRate;
  audio.muted = !state.voiceEnabled;
  state.activeAudio = audio;
  state.activeAudioOffset = timeOffset;

  await new Promise((resolve) => {
    if (audio.readyState >= 1) { resolve(); return; }
    audio.addEventListener("loadedmetadata", resolve, { once: true });
    audio.addEventListener("error", resolve, { once: true });
  });
  if (state.speakGeneration !== gen) return;

  if (startAtSec > 0) {
    const maxSeek = Number.isFinite(audio.duration) ? Math.max(0, audio.duration - 0.15) : startAtSec;
    audio.currentTime = Math.min(startAtSec, maxSeek);
  } else {
    audio.currentTime = 0;
  }

  let finished = false;
  const finishOnce = () => {
    if (finished || state.speakGeneration !== gen) return;
    finished = true;
    if (state.subtitleRaf) cancelAnimationFrame(state.subtitleRaf);
    const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
    setMouthTalking(false);
    state.activeAudio = null;
    state.activeAudioOffset = 0;
    if (onDone) onDone(dur);
  };

  const tick = () => {
    if (state.speakGeneration !== gen || finished || !state.activeAudio) return;
    const cur = timeOffset + (audio.currentTime || 0);
    if (trackLecture) {
      state.currentElapsedSec = cur;
      syncCueToTime(cueTimeline, cur);
      updateTimelineFromLocalSec(cur);
    }
    renderSubtitleAtTime(subData, cur);
    updateVoiceLipSync(subData, cur);
    if (!audio.paused && !audio.ended) {
      state.subtitleRaf = requestAnimationFrame(tick);
    }
  };

  audio.onplay = () => {
    if (state.speakGeneration !== gen) return;
    setMouthTalking(true);
    state.subtitleRaf = requestAnimationFrame(tick);
  };
  audio.onended = finishOnce;
  audio.onerror = () => {
    if (state.speakGeneration === gen && onError) onError();
  };

  await audio.play();
}

async function speakText(text, { onDone, startAtSec = 0, trackLecture = true, baseCue = "explaining", preloadedTts = null } = {}) {
  stopSpeech();
  const gen = state.speakGeneration;
  const cleanText = String(text || "").trim();
  if (!cleanText) {
    if (onDone) onDone();
    return;
  }

  if (trackLecture) state.currentElapsedSec = startAtSec;

  if (!state.voiceEnabled || state.voiceId === "browser") {
    speakWithBrowserFallback(cleanText, gen, { onDone, startAtSec, trackLecture, baseCue });
    return;
  }

  if (startAtSec <= 0) showSpeechBubble(cleanText);

  if (preloadedTts?.audio_base64) {
    try {
      const subData = buildSubtitleChunks(cleanText, preloadedTts.words);
      const cueTimeline = trackLecture ? buildSentenceTimeline(cleanText, subData.tokens, baseCue) : [];
      renderSubtitleAtTime(subData, startAtSec);
      if (trackLecture) syncCueToTime(cueTimeline, startAtSec);
      await playAudioPayload(preloadedTts, subData, cueTimeline, gen, {
        startAtSec,
        timeOffset: 0,
        trackLecture,
        onError: () => speakWithBrowserFallback(cleanText, gen, { onDone, startAtSec, trackLecture, baseCue }),
        onDone: () => { if (onDone) onDone(); },
      });
      return;
    } catch (_) {
      if (state.speakGeneration !== gen) return;
      speakWithBrowserFallback(cleanText, gen, { onDone, startAtSec, trackLecture, baseCue });
      return;
    }
  }

  const fullKey = `${state.voiceId}::${cleanText}`;
  const isFullCached = state.ttsCache.has(fullKey);
  const rawMatch = !isFullCached && trackLecture && startAtSec <= 0 && cleanText.split(/\s+/).length >= 24
    ? cleanText.match(/^(.+?[.!?])\s+([\s\S]+)$/)
    : null;
  const splitMatch = rawMatch && rawMatch[1].trim().split(/\s+/).length >= 8 ? rawMatch : null;

  try {
    if (splitMatch) {
      const part1Text = splitMatch[1].trim();
      const part2Text = splitMatch[2].trim();
      const p1Promise = fetchNeuralTts(part1Text, state.voiceId);
      const p2Promise = fetchNeuralTts(part2Text, state.voiceId);

      const tts1 = await p1Promise;
      if (state.speakGeneration !== gen) return;
      if (!tts1?.audio_base64) throw new Error("Empty TTS payload");

      const sub1 = buildSubtitleChunks(part1Text, tts1.words);
      const tl1 = trackLecture ? buildSentenceTimeline(part1Text, sub1.tokens, baseCue) : [];
      renderSubtitleAtTime(sub1, 0);
      if (trackLecture) syncCueToTime(tl1, 0);

      await playAudioPayload(tts1, sub1, tl1, gen, {
        startAtSec: 0,
        timeOffset: 0,
        trackLecture,
        onError: () => speakWithBrowserFallback(cleanText, gen, { onDone, startAtSec: 0, trackLecture, baseCue }),
        onDone: async (part1Dur) => {
          if (state.speakGeneration !== gen) return;
          const offset = part1Dur || (sub1.tokens[sub1.tokens.length - 1]?.end || 0);
          try {
            const tts2 = await p2Promise;
            if (state.speakGeneration !== gen) return;
            if (!tts2?.audio_base64) throw new Error("Empty part2 TTS");
            const mergedWords = [
              ...sub1.tokens,
              ...(tts2.words || []).map((w) => ({ ...w, start: w.start + offset, end: w.end + offset })),
            ];
            const fullSub = buildSubtitleChunks(cleanText, mergedWords);
            const fullTl = trackLecture ? buildSentenceTimeline(cleanText, fullSub.tokens, baseCue) : [];
            await playAudioPayload(tts2, fullSub, fullTl, gen, {
              startAtSec: 0,
              timeOffset: offset,
              trackLecture,
              onError: () => speakWithBrowserFallback(part2Text, gen, { onDone, startAtSec: 0, trackLecture: false, baseCue }),
              onDone: () => { if (onDone) onDone(); },
            });
          } catch (_) {
            if (state.speakGeneration === gen) {
              speakWithBrowserFallback(part2Text, gen, { onDone, startAtSec: 0, trackLecture: false, baseCue });
            }
          }
        },
      });
      return;
    }

    const tts = await fetchNeuralTts(cleanText, state.voiceId);
    if (state.speakGeneration !== gen) return;
    if (!tts?.audio_base64) throw new Error("Empty TTS payload");

    const subData = buildSubtitleChunks(cleanText, tts.words);
    const cueTimeline = trackLecture ? buildSentenceTimeline(cleanText, subData.tokens, baseCue) : [];
    renderSubtitleAtTime(subData, startAtSec);
    if (trackLecture) syncCueToTime(cueTimeline, startAtSec);

    await playAudioPayload(tts, subData, cueTimeline, gen, {
      startAtSec,
      timeOffset: 0,
      trackLecture,
      onError: () => speakWithBrowserFallback(cleanText, gen, { onDone, startAtSec, trackLecture, baseCue }),
      onDone: () => { if (onDone) onDone(); },
    });
  } catch (err) {
    if (state.speakGeneration !== gen) return;
    speakWithBrowserFallback(cleanText, gen, { onDone, startAtSec, trackLecture, baseCue });
  }
}

/* ---------- Editorial Slide Rendering ---------- */

function getCurrentSlide() {
  return state.lecture?.slides?.[state.currentSlideIndex] || null;
}

function getSlideSegments(slideIdx) {
  const slideScript = state.lecture?.script?.slides?.find((s) => s.slide_index === slideIdx);
  if (slideScript && slideScript.segments?.length) return slideScript.segments;
  const slide = state.lecture?.slides?.[slideIdx];
  if (!slide) return [];
  return [{
    id: `fallback_${slideIdx}`,
    slide_index: slideIdx,
    segment_index: 0,
    cue: "explaining",
    highlight_index: 0,
    board_caption: slide.title,
    spoken_text: `${slide.title}. ${(slide.bullets || []).join(" ")}`,
  }];
}

function getCurrentSegment() {
  const segs = getSlideSegments(state.currentSlideIndex);
  return segs[state.currentSegmentIndex] || segs[0] || null;
}

function formatClock(totalSec) {
  const sec = Math.max(0, Math.round(totalSec || 0));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

function buildTimelineModel() {
  const slides = state.lecture?.slides || [];
  let cursor = 0;
  const slideItems = [];
  const flatSegments = [];

  slides.forEach((slide, sIdx) => {
    const segs = getSlideSegments(sIdx);
    const slideStart = cursor;
    const segModels = segs.map((seg, gIdx) => {
      const words = String(seg.spoken_text || "").trim().split(/\s+/).filter(Boolean).length;
      const dur = Math.max(3.5, Math.round((words / 2.45) * 10) / 10);
      const model = {
        slideIndex: sIdx,
        segmentIndex: gIdx,
        slideTitle: slide.title || `Slide ${sIdx + 1}`,
        boardCaption: seg.board_caption || `Part ${gIdx + 1}`,
        startSec: cursor,
        endSec: cursor + dur,
        durationSec: dur,
      };
      cursor += dur;
      flatSegments.push(model);
      return model;
    });
    slideItems.push({
      slideIndex: sIdx,
      title: slide.title || `Slide ${sIdx + 1}`,
      startSec: slideStart,
      endSec: cursor,
      durationSec: Math.max(1, cursor - slideStart),
      segments: segModels,
    });
  });

  state.timelineModel = {
    totalSec: Math.max(1, cursor),
    slides: slideItems,
    flatSegments,
  };
}

function renderTimelineChapters() {
  const model = state.timelineModel;
  DOM.timelineChapters.innerHTML = "";
  if (!model || !model.slides.length) {
    DOM.timelineElapsed.textContent = "0:00";
    DOM.timelineTotal.textContent = "0:00";
    DOM.timelineThumb.style.left = "0%";
    return;
  }

  DOM.timelineTotal.textContent = formatClock(model.totalSec);
  model.slides.forEach((slideMod) => {
    const ch = document.createElement("div");
    ch.className = `timeline-chapter ${slideMod.slideIndex === state.currentSlideIndex ? "is-active" : ""}`;
    ch.style.flex = String(slideMod.durationSec);
    ch.dataset.slideIndex = String(slideMod.slideIndex);

    const fill = document.createElement("div");
    fill.className = "timeline-chapter-fill";
    ch.appendChild(fill);

    // Subtle ticks between segments inside each slide chapter
    slideMod.segments.slice(1).forEach((segMod) => {
      const tick = document.createElement("span");
      tick.className = "timeline-seg-tick";
      const rel = ((segMod.startSec - slideMod.startSec) / slideMod.durationSec) * 100;
      tick.style.left = `${rel.toFixed(2)}%`;
      ch.appendChild(tick);
    });

    DOM.timelineChapters.appendChild(ch);
  });

  updateTimelineFromLocalSec(state.currentElapsedSec || 0);
}

function updateTimelineAtGlobalSec(globalSec) {
  const model = state.timelineModel;
  if (!model || !model.slides.length) return;
  const clamped = Math.max(0, Math.min(model.totalSec, globalSec));
  const pct = (clamped / model.totalSec) * 100;

  DOM.timelineElapsed.textContent = formatClock(clamped);
  DOM.timelineThumb.style.left = `${pct.toFixed(2)}%`;
  DOM.lectureTimeline.setAttribute("aria-valuenow", String(Math.round(pct)));
  DOM.progressFill.style.width = `${pct.toFixed(2)}%`;

  const chapterEls = DOM.timelineChapters.children;
  for (let i = 0; i < model.slides.length; i += 1) {
    const sm = model.slides[i];
    const chEl = chapterEls[i];
    if (!chEl) continue;
    const fillEl = chEl.firstElementChild;
    chEl.classList.toggle("is-active", sm.slideIndex === state.currentSlideIndex);
    let chPct = 0;
    if (clamped >= sm.endSec) chPct = 100;
    else if (clamped > sm.startSec) chPct = ((clamped - sm.startSec) / sm.durationSec) * 100;
    if (fillEl) fillEl.style.width = `${chPct.toFixed(2)}%`;
  }
}

function updateTimelineFromLocalSec(localSec) {
  const model = state.timelineModel;
  if (!model) return;
  const segMod = model.flatSegments.find(
    (s) => s.slideIndex === state.currentSlideIndex && s.segmentIndex === state.currentSegmentIndex
  );
  if (!segMod) return;
  const globalSec = segMod.startSec + Math.min(segMod.durationSec, Math.max(0, localSec || 0));
  updateTimelineAtGlobalSec(globalSec);
}

function resolveTimelineTarget(ratio) {
  const model = state.timelineModel;
  if (!model || !model.flatSegments.length) return null;
  const r = Math.max(0, Math.min(0.9995, ratio));
  const targetSec = r * model.totalSec;
  const segMod =
    model.flatSegments.find((s) => targetSec >= s.startSec && targetSec < s.endSec) ||
    model.flatSegments[model.flatSegments.length - 1];
  return {
    targetSec,
    slideIndex: segMod.slideIndex,
    segmentIndex: segMod.segmentIndex,
    offsetSec: Math.max(0, targetSec - segMod.startSec),
    segMod,
  };
}

function seekToTimelinePosition(slideIdx, segmentIdx, offsetSec = 0, autoPlay = state.isPlaying) {
  if (!state.lecture) return;
  const totalSlides = state.lecture.slides.length;
  state.currentSlideIndex = Math.max(0, Math.min(totalSlides - 1, slideIdx));
  const segs = getSlideSegments(state.currentSlideIndex);
  state.currentSegmentIndex = Math.max(0, Math.min(segs.length - 1, segmentIdx));
  state.currentElapsedSec = offsetSec;
  state.isInterrupted = false;
  stopSpeech();
  DOM.quizPanel.classList.add("hidden");
  DOM.slideStage.classList.remove("hidden");
  renderSlide();
  updateTimelineFromLocalSec(offsetSec);
  warmLectureTts(state.currentSlideIndex);

  if (autoPlay) {
    state.resumeCheckpoint = null;
    state.isPlaying = true;
    updatePlaybackButtons();
    playCurrentSegment(offsetSec);
  } else {
    state.isPlaying = false;
    state.resumeCheckpoint = {
      slideIndex: state.currentSlideIndex,
      segmentIndex: state.currentSegmentIndex,
      timeSec: offsetSec,
    };
    setTeacherState("idle", "welcoming", `Slide ${state.currentSlideIndex + 1} of ${totalSlides}`);
    updatePlaybackButtons();
    const seg = getCurrentSegment();
    if (seg) showSpeechBubble(seg.spoken_text, `Slide ${state.currentSlideIndex + 1} of ${totalSlides}`);
  }
}

function renderOutline() {
  const slides = state.lecture?.slides || [];
  DOM.slideStepper.innerHTML = "";
  slides.forEach((slide, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `outline-item ${idx === state.currentSlideIndex ? "active" : ""}`;
    btn.innerHTML = `<span class="outline-num">${String(idx + 1).padStart(2, "0")}</span><span>${escapeHtml(slide.title)}</span>`;
    btn.onclick = () => {
      jumpToSlide(idx, state.isPlaying);
      if (window.innerWidth <= 820) DOM.outlineSidebar.classList.add("hidden");
    };
    DOM.slideStepper.appendChild(btn);

    const segs = getSlideSegments(idx);
    if (segs.length > 1) {
      const subWrap = document.createElement("div");
      subWrap.className = "outline-segs";
      segs.forEach((seg, gIdx) => {
        const segBtn = document.createElement("button");
        segBtn.type = "button";
        const isCur = idx === state.currentSlideIndex && gIdx === state.currentSegmentIndex;
        segBtn.className = `outline-seg-btn ${isCur ? "active" : ""}`;
        segBtn.textContent = seg.board_caption || `Part ${gIdx + 1}`;
        segBtn.onclick = () => {
          seekToTimelinePosition(idx, gIdx, 0, state.isPlaying);
          if (window.innerWidth <= 820) DOM.outlineSidebar.classList.add("hidden");
        };
        subWrap.appendChild(segBtn);
      });
      DOM.slideStepper.appendChild(subWrap);
    }
  });

  const total = slides.length;
  const counterLabel = total ? `${state.currentSlideIndex + 1} / ${total}` : "0 / 0";
  DOM.slideCounter.textContent = counterLabel;
  DOM.headerSlideStatus.textContent = total ? `Slide ${counterLabel}` : "0 / 0";
  DOM.qaContextPill.textContent = total ? `Slide ${state.currentSlideIndex + 1}` : "Classroom";
  updateTimelineFromLocalSec(state.currentElapsedSec || 0);
}

function renderSlide() {
  const slide = getCurrentSlide();
  if (!slide) return;
  const total = state.lecture.slides.length;
  const seg = getCurrentSegment();
  const activeHighlight = (state.isPlaying || state.isInterrupted) ? seg?.highlight_index : null;
  const hasFocus = activeHighlight !== null && activeHighlight !== undefined;
  DOM.slideStage.classList.toggle("has-focus", hasFocus);
  const hl = (idx) => (activeHighlight === idx ? "is-active" : "");

  const layout = slide.layout || (state.currentSlideIndex === 0 ? "cover" : "concept");
  const td = state.lecture?.topic_data || {};
  const topicTitle = td.topic || "Lesson";

  if (layout === "cover" || state.currentSlideIndex === 0) {
    const meta = slide.tagline || [td.audience_level, td.duration].filter(Boolean).join(" · ") || "Interactive Lecture";
    DOM.slideStage.innerHTML = `
      <div class="slide-cover">
        <div class="slide-kicker-row">${escapeHtml(meta)}</div>
        <h1>${escapeHtml(slide.title || topicTitle)}</h1>
        ${slide.subtitle ? `<p class="cover-subtitle">${escapeHtml(slide.subtitle)}</p>` : ""}
        ${slide.key_highlight ? `
          <div class="editorial-callout teach-item ${hl(0)}">
            <div class="callout-label">Framing Question</div>
            <div class="callout-body">${escapeHtml(slide.key_highlight)}</div>
          </div>` : ""}
      </div>`;
    renderOutline();
    return;
  }

  let bodyHtml = "";

  if (layout === "objectives") {
    const rows = (slide.bullets || []).map((b, i) => `
      <div class="editorial-row teach-item ${hl(i)}">
        <span class="row-marker">${String(i + 1).padStart(2, "0")}</span>
        <div>${escapeHtml(b)}</div>
      </div>`).join("");
    bodyHtml = `
      <div class="editorial-list">${rows}</div>
      ${slide.callout ? `
        <div class="editorial-callout is-subtle">
          <div class="callout-label">Why this matters</div>
          <div class="callout-body">${escapeHtml(slide.callout)}</div>
        </div>` : ""}`;
  } else if (layout === "concept") {
    const cards = (slide.cards || []).map((c, i) => `
      <div class="concept-block teach-item ${hl(i)}">
        <div class="block-kicker">${escapeHtml(c.tag || `Concept ${i + 1}`)}</div>
        <h3>${escapeHtml(c.heading || "")}</h3>
        <p>${escapeHtml(c.body || "")}</p>
      </div>`).join("");
    bodyHtml = `
      ${slide.summary ? `<div class="slide-lead">${escapeHtml(slide.summary)}</div>` : ""}
      <div class="concept-grid">${cards}</div>
      ${slide.callout ? `
        <div class="editorial-callout">
          <div class="callout-label">Mental Model</div>
          <div class="callout-body">${escapeHtml(slide.callout)}</div>
        </div>` : ""}`;
  } else if (layout === "flow") {
    const steps = (slide.steps || []).map((s, i) => `
      <div class="flow-step teach-item ${hl(i)}">
        <div class="flow-num">Step ${String(i + 1).padStart(2, "0")}</div>
        <h4>${escapeHtml(s.title || `Step ${i + 1}`)}</h4>
        <p>${escapeHtml(s.description || "")}</p>
        ${s.detail ? `<div class="flow-detail">${escapeHtml(s.detail)}</div>` : ""}
      </div>`).join("");
    bodyHtml = `
      <div class="flow-grid">${steps}</div>
      ${slide.callout ? `
        <div class="editorial-callout is-subtle">
          <div class="callout-label">Checkpoint</div>
          <div class="callout-body">${escapeHtml(slide.callout)}</div>
        </div>` : ""}`;
  } else if (layout === "worked_example") {
    const walk = (slide.walkthrough || []).map((w, i) => `
      <div class="walk-step teach-item ${hl(i)}">
        <span class="walk-num">${String(i + 1).padStart(2, "0")}</span>
        <div>${escapeHtml(w)}</div>
      </div>`).join("");
    bodyHtml = `
      ${slide.scenario ? `
        <div class="editorial-callout is-subtle">
          <div class="callout-label">Scenario</div>
          <div class="callout-body">${escapeHtml(slide.scenario)}</div>
        </div>` : ""}
      <div class="worked-split">
        <div class="code-block-wrap">
          <div class="code-block-head">Worked Example</div>
          <pre class="code-panel">${escapeHtml(slide.code_or_example || "")}</pre>
        </div>
        <div class="walkthrough-list">${walk}</div>
      </div>`;
  } else if (layout === "comparison") {
    const headers = (slide.headers || []).map((h) => `<th>${escapeHtml(h)}</th>`).join("");
    const rows = (slide.rows || []).map((r, i) => `
      <tr class="teach-item ${hl(i)}">${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("");
    bodyHtml = `
      <table class="editorial-table">
        <thead><tr>${headers}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${slide.takeaway ? `
        <div class="editorial-callout">
          <div class="callout-label">Rule of Thumb</div>
          <div class="callout-body">${escapeHtml(slide.takeaway)}</div>
        </div>` : ""}`;
  } else if (layout === "pitfalls") {
    const items = (slide.mistakes || []).map((m, i) => `
      <div class="pitfall-row teach-item ${hl(i)}">
        <div class="pitfall-name">${escapeHtml(m.mistake || "")}</div>
        <div class="pitfall-why">${escapeHtml(m.why_it_fails || "")}</div>
        <div class="pitfall-fix">${escapeHtml(m.fix || "")}</div>
      </div>`).join("");
    bodyHtml = `<div class="pitfalls-table">${items}</div>`;
  } else if (layout === "recap") {
    const items = (slide.takeaways || slide.bullets || []).map((t, i) => `
      <div class="editorial-row teach-item ${hl(i)}">
        <span class="row-marker">${String(i + 1).padStart(2, "0")}</span>
        <div>${escapeHtml(t)}</div>
      </div>`).join("");
    bodyHtml = `
      <div class="editorial-list">${items}</div>
      ${slide.next_steps ? `
        <div class="editorial-callout">
          <div class="callout-label">Next Step</div>
          <div class="callout-body">${escapeHtml(slide.next_steps)}</div>
        </div>` : ""}`;
  } else if (layout === "knowledge_check") {
    const qs = (slide.questions || []).map((q, i) => `
      <div class="check-item teach-item ${hl(i)}">
        <div class="check-q">${i + 1}. ${escapeHtml(q.question || "")}</div>
        <div class="check-hint">Hint: ${escapeHtml(q.answer_hint || "")}</div>
      </div>`).join("");
    bodyHtml = `<div class="check-list">${qs}</div>`;
  } else {
    const items = (slide.bullets || []).map((b, i) => `
      <div class="editorial-row teach-item ${hl(i)}">
        <span class="row-marker">${String(i + 1).padStart(2, "0")}</span>
        <div>${escapeHtml(b)}</div>
      </div>`).join("");
    bodyHtml = `<div class="editorial-list">${items}</div>`;
  }

  DOM.slideStage.innerHTML = `
    <div class="slide-header">
      <div>
        <div class="slide-topic-meta">${escapeHtml(topicTitle)}</div>
        <h2>${escapeHtml(slide.title)}</h2>
        ${slide.subtitle ? `<p class="slide-subtitle">${escapeHtml(slide.subtitle)}</p>` : ""}
      </div>
      <div class="slide-index-label">${state.currentSlideIndex + 1} / ${total}</div>
    </div>
    <div class="slide-body">${bodyHtml}</div>`;
  renderOutline();
}

/* ---------- Lecture Playback Loop ---------- */

function updatePlaybackButtons() {
  const canResume = state.isInterrupted || Boolean(state.resumeCheckpoint);
  DOM.playIcon.classList.toggle("hidden", state.isPlaying);
  DOM.pauseIcon.classList.toggle("hidden", !state.isPlaying);
  DOM.playPauseLabel.textContent = state.isPlaying ? "Pause" : (canResume ? "Resume" : "Start");
  DOM.resumeQuickBtn.classList.toggle("hidden", !state.isInterrupted);
  DOM.resumeFromDrawerBtn.classList.toggle("hidden", !state.isInterrupted);
}

function playCurrentSegment(startAtSec = 0) {
  if (!state.lecture || !state.isPlaying) return;
  const slides = state.lecture.slides || [];
  if (state.currentSlideIndex >= slides.length) {
    state.isPlaying = false;
    state.resumeCheckpoint = null;
    updatePlaybackButtons();
    setTeacherState("idle", "celebrating", "Lesson complete");
    showSpeechBubble("We have reached the end of this lecture. Open Quiz in the header to test your understanding, or ask a question below.", "Complete");
    return;
  }

  const segs = getSlideSegments(state.currentSlideIndex);
  if (state.currentSegmentIndex >= segs.length) {
    state.currentSlideIndex += 1;
    state.currentSegmentIndex = 0;
    playCurrentSegment(0);
    return;
  }

  const seg = segs[state.currentSegmentIndex];
  renderSlide();
  const initialCue = inferSentenceCue(seg.spoken_text.split(/(?<=[.!?])\s+/)[0] || seg.spoken_text, seg.cue || "explaining");
  setTeacherState("speaking", initialCue, `Slide ${state.currentSlideIndex + 1} of ${slides.length}`);
  if (startAtSec <= 0) {
    showSpeechBubble(seg.spoken_text, `Slide ${state.currentSlideIndex + 1} of ${slides.length}`);
  } else {
    DOM.teacherStatusLabel.textContent = `Slide ${state.currentSlideIndex + 1} of ${slides.length}`;
    if (!state.captionHidden) DOM.speechBubble.classList.remove("hidden");
  }
  prefetchUpcomingSegments(state.currentSlideIndex, state.currentSegmentIndex);

  speakText(seg.spoken_text, {
    startAtSec,
    trackLecture: true,
    baseCue: seg.cue || "explaining",
    onDone: () => {
      if (!state.isPlaying) return;
      state.resumeCheckpoint = null;
      state.currentElapsedSec = 0;
      state.currentSegmentIndex += 1;
      state.playbackTimer = setTimeout(() => playCurrentSegment(0), 450);
    },
  });
}

function saveLectureCheckpoint() {
  const timeSec = state.activeAudio
    ? ((state.activeAudioOffset || 0) + (state.activeAudio.currentTime || 0))
    : (state.currentElapsedSec || 0);
  state.resumeCheckpoint = {
    slideIndex: state.currentSlideIndex,
    segmentIndex: state.currentSegmentIndex,
    timeSec: Math.max(0, timeSec - 0.15),
  };
}

function startOrResumeLecture() {
  if (!state.lecture) return;
  unlockAudioPlayer();
  const cp = state.resumeCheckpoint;
  let resumeSec = 0;
  if (cp) {
    state.currentSlideIndex = cp.slideIndex;
    state.currentSegmentIndex = cp.segmentIndex;
    resumeSec = cp.timeSec || 0;
  }
  state.resumeCheckpoint = null;
  state.isInterrupted = false;
  state.isPlaying = true;
  DOM.quizPanel.classList.add("hidden");
  DOM.slideStage.classList.remove("hidden");
  updatePlaybackButtons();
  playCurrentSegment(resumeSec);
}

function pauseLecture(reasonLabel = "Paused") {
  if (state.isPlaying) saveLectureCheckpoint();
  state.isPlaying = false;
  stopSpeech();
  setTeacherState("idle", "thinking", reasonLabel);
  updatePlaybackButtons();
}

function jumpToSlide(idx, autoPlay = false) {
  if (!state.lecture) return;
  const total = state.lecture.slides.length;
  state.currentSlideIndex = Math.max(0, Math.min(total - 1, idx));
  state.currentSegmentIndex = 0;
  state.resumeCheckpoint = null;
  state.currentElapsedSec = 0;
  stopSpeech();
  renderSlide();
  warmLectureTts(state.currentSlideIndex);
  if (autoPlay) {
    state.isInterrupted = false;
    state.isPlaying = true;
    updatePlaybackButtons();
    playCurrentSegment(0);
  } else {
    state.isPlaying = false;
    setTeacherState("idle", "welcoming", `Slide ${state.currentSlideIndex + 1} of ${total}`);
    updatePlaybackButtons();
    const seg = getCurrentSegment();
    if (seg) showSpeechBubble(seg.spoken_text, `Slide ${state.currentSlideIndex + 1} of ${total}`);
  }
}

/* ---------- Interrupt & Live Q&A ---------- */

function appendQaMessage(role, text) {
  state.chatHistory.push({ role, text });
  DOM.qaCountBadge.textContent = String(state.chatHistory.length);
  const div = document.createElement("div");
  div.className = `qa-msg ${role}`;
  if (role === "teacher") div.innerHTML = renderSafeMarkdown(text);
  else div.textContent = text;
  DOM.qaMessages.appendChild(div);
  DOM.qaMessages.scrollTop = DOM.qaMessages.scrollHeight;
}

async function handleInterruptQuestion(questionText) {
  const q = questionText.trim();
  if (!q) return;
  if (!state.lecture) {
    alert("Load or create a lecture first.");
    return;
  }

  unlockAudioPlayer();
  const wasTeaching = state.isPlaying;
  if (state.isPlaying) saveLectureCheckpoint();
  state.isPlaying = false;
  state.isInterrupted = true;
  stopSpeech();
  updatePlaybackButtons();

  DOM.qaDrawer.classList.remove("hidden");
  appendQaMessage("user", q);
  DOM.chatInput.value = "";
  DOM.askBtn.disabled = true;
  DOM.qaSuggestions.innerHTML = "";

  setTeacherState("thinking", "thinking", "Thinking");
  showSpeechBubble("Let me review that in the context of this slide.", "Thinking");

  try {
    const res = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: q,
        topic_data: state.lecture.topic_data || {},
        current_slide: getCurrentSlide(),
        current_segment: getCurrentSegment(),
        slides_outline: (state.lecture.slides || []).map((s) => ({ title: s.title })),
        chat_history: state.chatHistory.slice(-8),
        voice: state.voiceEnabled ? state.voiceId : null,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Q&A request failed.");

    appendQaMessage("teacher", data.answer_markdown || data.answer_spoken);
    (data.follow_up_suggestions || []).forEach((s) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "qa-chip";
      chip.textContent = s;
      chip.onclick = () => handleInterruptQuestion(s);
      DOM.qaSuggestions.appendChild(chip);
    });

    setTeacherState("answering", data.cue || "answering", wasTeaching ? "Answering (Paused)" : "Answering");
    showSpeechBubble(data.answer_spoken, "Answering");
    speakText(data.answer_spoken, {
      trackLecture: false,
      baseCue: data.cue || "answering",
      preloadedTts: data.tts || null,
      onDone: () => {
        setTeacherState("idle", "welcoming", "Paused — Ready to resume");
      },
    });
  } catch (err) {
    appendQaMessage("teacher", `Unable to reach the tutor service: ${err.message}`);
    setTeacherState("idle", "thinking", "Error");
  } finally {
    DOM.askBtn.disabled = false;
  }
}

/* ---------- Interactive Quiz ---------- */

function renderQuizPanel() {
  const qs = state.lecture?.quiz || [];
  if (!qs.length) {
    DOM.quizPanel.innerHTML = `
      <div class="quiz-header">
        <div><h2>Knowledge Quiz</h2><div class="quiz-score">No quiz questions available for this lecture.</div></div>
        <button id="closeQuizBtn" class="btn btn-secondary btn-sm" type="button">Back to lecture</button>
      </div>`;
    el("closeQuizBtn").onclick = closeQuizView;
    return;
  }
  const labels = ["A", "B", "C", "D"];
  let score = 0;
  let answered = 0;
  qs.forEach((q) => {
    if (state.quizAnswers[q.id] !== undefined) {
      answered += 1;
      if (state.quizAnswers[q.id] === q.correct_index) score += 1;
    }
  });

  DOM.quizPanel.innerHTML = `
    <div class="quiz-header">
      <div>
        <h2>Knowledge Quiz</h2>
        <div class="quiz-score">Score: ${score} of ${qs.length} (${answered} answered)</div>
      </div>
      <button id="closeQuizBtn" class="btn btn-secondary btn-sm" type="button">Back to lecture</button>
    </div>
    ${qs.map((q) => {
      const picked = state.quizAnswers[q.id];
      return `
        <div class="quiz-card">
          <div class="quiz-q">${q.id}. ${escapeHtml(q.question)}</div>
          <div class="quiz-options">
            ${q.options.map((opt, idx) => {
              let cls = "quiz-opt";
              if (picked !== undefined) {
                if (idx === q.correct_index) cls += " correct";
                else if (idx === picked) cls += " wrong";
              }
              return `<button type="button" class="${cls}" data-qid="${q.id}" data-idx="${idx}">${labels[idx]}. ${escapeHtml(opt)}</button>`;
            }).join("")}
          </div>
          ${picked !== undefined ? `<div class="quiz-explanation">${escapeHtml(q.explanation)}</div>` : ""}
        </div>`;
    }).join("")}
  `;

  el("closeQuizBtn").onclick = closeQuizView;
  DOM.quizPanel.querySelectorAll(".quiz-opt").forEach((btn) => {
    btn.onclick = () => {
      const qid = Number(btn.dataset.qid);
      const idx = Number(btn.dataset.idx);
      state.quizAnswers[qid] = idx;
      const q = qs.find((item) => item.id === qid);
      const right = q && idx === q.correct_index;
      setTeacherState("answering", right ? "celebrating" : "explaining", right ? "Correct" : "Review");
      showSpeechBubble(right ? `Correct. ${q.explanation}` : `Not quite. ${q.explanation}`, right ? "Correct" : "Explanation");
      renderQuizPanel();
    };
  });
}

function closeQuizView() {
  DOM.quizPanel.classList.add("hidden");
  DOM.slideStage.classList.remove("hidden");
  DOM.quizToggleBtn.classList.remove("active");
}

/* ---------- Project Loading & Lecture Creation ---------- */

function loadLecturePackage(pkg) {
  stopSpeech();
  state.lecture = pkg;
  state.currentSlideIndex = 0;
  state.currentSegmentIndex = 0;
  state.isPlaying = false;
  state.isInterrupted = false;
  state.resumeCheckpoint = null;
  state.currentElapsedSec = 0;
  state.chatHistory = [];
  state.quizAnswers = {};
  DOM.qaMessages.innerHTML = "";
  DOM.qaSuggestions.innerHTML = "";
  DOM.qaCountBadge.textContent = "0";
  closeQuizView();

  const pid = pkg.project_id;
  const setDl = (anchor, fname) => {
    if (fname && pid) {
      anchor.href = `/api/projects/${encodeURIComponent(pid)}/download/${encodeURIComponent(fname)}`;
      anchor.classList.remove("disabled");
    } else {
      anchor.href = "#";
      anchor.classList.add("disabled");
    }
  };
  setDl(DOM.dlPptx, pkg.files?.pptx);
  setDl(DOM.dlScript, pkg.files?.script);
  setDl(DOM.dlQuiz, pkg.files?.quiz);

  buildTimelineModel();
  renderTimelineChapters();
  updatePlaybackButtons();
  renderSlide();
  warmLectureTts(0);
  const seg = getCurrentSegment();
  setTeacherState("idle", "welcoming", "Ready");
  showSpeechBubble(
    seg ? seg.spoken_text : `Loaded "${pkg.topic_data?.topic || pid}". Press Start when ready.`,
    "Ready"
  );
}

async function refreshProjects(selectId = null) {
  const res = await fetch("/api/projects");
  const data = await res.json();
  state.projects = data.projects || [];
  DOM.projectSelect.innerHTML = "";

  if (!state.projects.length) {
    DOM.projectSelect.innerHTML = `<option value="">No lectures yet</option>`;
    return;
  }

  state.projects.forEach((p) => {
    const opt = document.createElement("option");
    opt.value = p.project_id;
    opt.textContent = `${p.topic} (${p.slide_count} slides)`;
    DOM.projectSelect.appendChild(opt);
  });

  const targetId = selectId || state.projects.find((p) => !p.is_legacy)?.project_id || state.projects[0].project_id;
  DOM.projectSelect.value = targetId;
  await openProject(targetId);
}

async function openProject(projectId) {
  if (!projectId) return;
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}`);
  if (!res.ok) return;
  const pkg = await res.json();
  loadLecturePackage(pkg);
}

function openCreatorModal() {
  DOM.creatorModal.classList.remove("hidden");
  DOM.modalStep1.classList.remove("hidden");
  DOM.modalStep2.classList.add("hidden");
  DOM.modalLoading.classList.add("hidden");
  DOM.promptInput.focus();
}

function populatePlanEditor(plan) {
  state.draftPlan = plan;
  DOM.planTopic.value = plan.topic || "";
  DOM.planAudience.value = plan.audience_level || "";
  DOM.planDuration.value = plan.duration || "";
  DOM.planStyle.value = plan.teaching_style || "";
  DOM.planSlides.value = plan.slide_count || 9;
  DOM.planGoals.value = (plan.key_goals || []).join("\n");
}

function readPlanEditor() {
  return {
    topic: DOM.planTopic.value.trim(),
    audience_level: DOM.planAudience.value.trim(),
    duration: DOM.planDuration.value.trim(),
    teaching_style: DOM.planStyle.value.trim(),
    slide_count: Math.max(7, Math.min(12, Number(DOM.planSlides.value) || 9)),
    key_goals: DOM.planGoals.value.split("\n").map((s) => s.trim()).filter(Boolean),
  };
}

function showModalLoading(title, subtitle) {
  DOM.modalStep1.classList.add("hidden");
  DOM.modalStep2.classList.add("hidden");
  DOM.modalLoading.classList.remove("hidden");
  DOM.loadingTitle.textContent = title;
  DOM.loadingSubtitle.textContent = subtitle;
}

/* ---------- Navigation, Outline & Fullscreen ---------- */

function toggleOutline() {
  const isHidden = DOM.outlineSidebar.classList.toggle("hidden");
  DOM.outlineToggleBtn.classList.toggle("active", !isHidden);
}

DOM.outlineToggleBtn.onclick = toggleOutline;
DOM.closeOutlineBtn.onclick = () => {
  DOM.outlineSidebar.classList.add("hidden");
  DOM.outlineToggleBtn.classList.remove("active");
};

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

document.addEventListener("fullscreenchange", () => {
  const fs = Boolean(document.fullscreenElement);
  DOM.fsEnterIcon.classList.toggle("hidden", fs);
  DOM.fsExitIcon.classList.toggle("hidden", !fs);
});

DOM.fullscreenBtn.onclick = toggleFullscreen;

DOM.exportMenuBtn.onclick = (e) => {
  e.stopPropagation();
  const isHidden = DOM.exportDropdown.classList.toggle("hidden");
  DOM.exportMenuBtn.setAttribute("aria-expanded", String(!isHidden));
};

document.addEventListener("click", (e) => {
  if (!DOM.exportDropdown.contains(e.target) && e.target !== DOM.exportMenuBtn && !DOM.exportMenuBtn.contains(e.target)) {
    DOM.exportDropdown.classList.add("hidden");
    DOM.exportMenuBtn.setAttribute("aria-expanded", "false");
  }
});

/* ---------- Event Wiring ---------- */

DOM.projectSelect.onchange = (e) => openProject(e.target.value);
DOM.newLectureBtn.onclick = openCreatorModal;
DOM.emptyNewBtn.onclick = openCreatorModal;
DOM.closeModalBtn.onclick = () => DOM.creatorModal.classList.add("hidden");
DOM.backToStep1Btn.onclick = () => {
  DOM.modalStep2.classList.add("hidden");
  DOM.modalStep1.classList.remove("hidden");
};

document.querySelectorAll(".example-link").forEach((btn) => {
  btn.onclick = () => { DOM.promptInput.value = btn.dataset.prompt; };
});

DOM.planBtn.onclick = async () => {
  const prompt = DOM.promptInput.value.trim();
  if (!prompt) return;
  showModalLoading("Structuring curriculum plan", "Identifying topic scope, learning objectives, and pacing.");
  try {
    const res = await fetch("/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Failed to parse prompt.");
    populatePlanEditor(data.topic_data);
    DOM.modalLoading.classList.add("hidden");
    DOM.modalStep2.classList.remove("hidden");
  } catch (err) {
    alert(err.message);
    DOM.modalLoading.classList.add("hidden");
    DOM.modalStep1.classList.remove("hidden");
  }
};

DOM.refineBtn.onclick = async () => {
  const fb = DOM.refineFeedback.value.trim();
  if (!fb) return;
  DOM.refineBtn.disabled = true;
  DOM.refineBtn.textContent = "Refining...";
  try {
    const res = await fetch("/api/plan/refine", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic_data: readPlanEditor(), feedback: fb }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Refine failed.");
    populatePlanEditor(data.topic_data);
    DOM.refineFeedback.value = "";
  } catch (err) {
    alert(err.message);
  } finally {
    DOM.refineBtn.disabled = false;
    DOM.refineBtn.textContent = "Refine plan";
  }
};

async function runGeneration(payload) {
  showModalLoading(
    "Building lecture package",
    "Generating slides, exporting PowerPoint, writing synchronized narration, and building the quiz."
  );
  try {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const pkg = await res.json();
    if (!res.ok) throw new Error(pkg.detail || "Generation failed.");
    DOM.creatorModal.classList.add("hidden");
    await refreshProjects(pkg.project_id);
  } catch (err) {
    alert(`Generation error: ${err.message}`);
    DOM.modalLoading.classList.add("hidden");
    DOM.modalStep1.classList.remove("hidden");
  }
}

DOM.generateBtn.onclick = () => {
  runGeneration({
    topic_data: readPlanEditor(),
    project_name: DOM.planFolder.value.trim() || null,
  });
};

DOM.quickGenerateBtn.onclick = () => {
  const prompt = DOM.promptInput.value.trim();
  if (!prompt) return;
  runGeneration({ prompt });
};

DOM.playPauseBtn.onclick = () => {
  if (state.isPlaying) pauseLecture("Paused");
  else startOrResumeLecture();
};

DOM.prevSlideBtn.onclick = () => jumpToSlide(state.currentSlideIndex - 1, state.isPlaying);
DOM.nextSlideBtn.onclick = () => jumpToSlide(state.currentSlideIndex + 1, state.isPlaying);

DOM.voiceToggleBtn.onclick = () => {
  state.voiceEnabled = !state.voiceEnabled;
  DOM.volOnIcon.classList.toggle("hidden", !state.voiceEnabled);
  DOM.volOffIcon.classList.toggle("hidden", state.voiceEnabled);
  if (!state.voiceEnabled) {
    if (state.activeAudio) state.activeAudio.muted = true;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  } else if (state.activeAudio) {
    state.activeAudio.muted = false;
  }
};

DOM.voiceSelect.onchange = (e) => {
  state.voiceId = e.target.value || "andrew";
  warmLectureTts(state.currentSlideIndex);
  if (state.isPlaying) {
    saveLectureCheckpoint();
    playCurrentSegment(state.resumeCheckpoint?.timeSec || 0);
  }
};

DOM.speedSelect.onchange = (e) => {
  state.speechRate = Number(e.target.value) || 1.0;
  if (state.activeAudio) state.activeAudio.playbackRate = state.speechRate;
};

DOM.quizToggleBtn.onclick = () => {
  const willShow = DOM.quizPanel.classList.contains("hidden");
  if (willShow) {
    if (state.isPlaying) pauseLecture("Quiz");
    DOM.qaDrawer.classList.add("hidden");
    DOM.slideStage.classList.add("hidden");
    DOM.quizPanel.classList.remove("hidden");
    DOM.quizToggleBtn.classList.add("active");
    renderQuizPanel();
  } else {
    closeQuizView();
  }
};

function setCaptionsVisible(visible) {
  state.captionHidden = !visible;
  DOM.speechBubble.classList.toggle("hidden", !visible);
  DOM.captionsToggleBtn.classList.toggle("active", visible);
}

DOM.toggleCaptionBtn.onclick = () => setCaptionsVisible(false);
DOM.captionsToggleBtn.onclick = () => setCaptionsVisible(state.captionHidden);

DOM.teacherAvatarWrap.onclick = () => {
  if (state.isPlaying) pauseLecture("Paused");
  else startOrResumeLecture();
};
DOM.teacherAvatarWrap.onkeydown = (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    DOM.teacherAvatarWrap.click();
  }
};

/* ---------- Timeline Scrubbing & Hover Preview ---------- */

function getTimelineRatioFromEvent(clientX) {
  const rect = DOM.lectureTimeline.getBoundingClientRect();
  if (!rect.width) return 0;
  return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
}

function showTimelineTooltip(ratio) {
  const hit = resolveTimelineTarget(ratio);
  if (!hit) {
    DOM.timelineTooltip.classList.add("hidden");
    return;
  }
  const pct = Math.max(6, Math.min(94, ratio * 100));
  DOM.timelineTooltip.style.left = `${pct}%`;
  DOM.timelineTooltip.textContent = `Slide ${hit.slideIndex + 1} · ${hit.segMod.boardCaption} · ${formatClock(hit.targetSec)}`;
  DOM.timelineTooltip.classList.remove("hidden");
}

DOM.lectureTimeline.addEventListener("pointerdown", (e) => {
  if (!state.timelineModel) return;
  state.isScrubbing = true;
  DOM.lectureTimeline.classList.add("is-dragging");
  DOM.lectureTimeline.setPointerCapture?.(e.pointerId);
  const ratio = getTimelineRatioFromEvent(e.clientX);
  updateTimelineAtGlobalSec(ratio * state.timelineModel.totalSec);
  showTimelineTooltip(ratio);
});

DOM.lectureTimeline.addEventListener("pointermove", (e) => {
  if (!state.timelineModel) return;
  const ratio = getTimelineRatioFromEvent(e.clientX);
  showTimelineTooltip(ratio);
  if (state.isScrubbing) {
    updateTimelineAtGlobalSec(ratio * state.timelineModel.totalSec);
  }
});

DOM.lectureTimeline.addEventListener("pointerup", (e) => {
  if (!state.isScrubbing) return;
  state.isScrubbing = false;
  DOM.lectureTimeline.classList.remove("is-dragging");
  const ratio = getTimelineRatioFromEvent(e.clientX);
  const hit = resolveTimelineTarget(ratio);
  if (hit) {
    seekToTimelinePosition(hit.slideIndex, hit.segmentIndex, hit.offsetSec, state.isPlaying);
  }
});

DOM.lectureTimeline.addEventListener("pointerleave", () => {
  if (!state.isScrubbing) DOM.timelineTooltip.classList.add("hidden");
});

DOM.lectureTimeline.addEventListener("keydown", (e) => {
  if (!state.timelineModel) return;
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
    e.preventDefault();
    e.stopPropagation();
    const curSeg = state.timelineModel.flatSegments.find(
      (s) => s.slideIndex === state.currentSlideIndex && s.segmentIndex === state.currentSegmentIndex
    );
    const curGlobal = (curSeg?.startSec || 0) + (state.currentElapsedSec || 0);
    const delta = e.key === "ArrowRight" ? 8 : -8;
    const hit = resolveTimelineTarget((curGlobal + delta) / state.timelineModel.totalSec);
    if (hit) seekToTimelinePosition(hit.slideIndex, hit.segmentIndex, hit.offsetSec, state.isPlaying);
  }
});

DOM.chatInput.addEventListener("focus", () => {
  if (state.isPlaying) {
    pauseLecture("Listening");
    state.isInterrupted = true;
    updatePlaybackButtons();
  }
});

DOM.chatForm.onsubmit = (e) => {
  e.preventDefault();
  handleInterruptQuestion(DOM.chatInput.value);
};

DOM.toggleQaDrawerBtn.onclick = () => DOM.qaDrawer.classList.toggle("hidden");
DOM.closeQaBtn.onclick = () => DOM.qaDrawer.classList.add("hidden");
DOM.resumeQuickBtn.onclick = startOrResumeLecture;
DOM.resumeFromDrawerBtn.onclick = () => {
  DOM.qaDrawer.classList.add("hidden");
  startOrResumeLecture();
};

const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
if (SpeechRec) {
  DOM.micBtn.classList.remove("hidden");
  const rec = new SpeechRec();
  rec.lang = "en-US";
  rec.onresult = (ev) => {
    const transcript = ev.results?.[0]?.[0]?.transcript;
    if (transcript) {
      DOM.chatInput.value = transcript;
      handleInterruptQuestion(transcript);
    }
  };
  DOM.micBtn.onclick = () => {
    if (state.isPlaying) {
      pauseLecture("Listening");
      state.isInterrupted = true;
      updatePlaybackButtons();
    }
    rec.start();
  };
}

document.addEventListener("keydown", (e) => {
  if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
  if (e.code === "Space") {
    e.preventDefault();
    DOM.playPauseBtn.click();
  } else if (e.code === "ArrowRight") {
    DOM.nextSlideBtn.click();
  } else if (e.code === "ArrowLeft") {
    DOM.prevSlideBtn.click();
  } else if (e.key === "f" || e.key === "F") {
    toggleFullscreen();
  } else if (e.key === "o" || e.key === "O") {
    toggleOutline();
  } else if (e.key === "Escape") {
    DOM.creatorModal.classList.add("hidden");
    DOM.exportDropdown.classList.add("hidden");
  }
});

if ("speechSynthesis" in window) window.speechSynthesis.getVoices();
refreshProjects().catch((err) => console.error(err));
