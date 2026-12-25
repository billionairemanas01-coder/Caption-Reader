import {
  formatTime,
  formatTranscript,
  parseCaptionText,
  youtubeVideoId,
} from './study-utils.js';

const videoForm = document.querySelector('#video-form');
const videoInput = document.querySelector('#video-url');
const captionForm = document.querySelector('#caption-form');
const captionUrl = document.querySelector('#caption-url');
const captionFile = document.querySelector('#caption-file');
const transcriptElement = document.querySelector('#transcript');
const cueCountElement = document.querySelector('#cue-count');
const statusElement = document.querySelector('#status');
const keyInput = document.querySelector('#api-key');
const modelInput = document.querySelector('#model');
const resultElement = document.querySelector('#result');
const speakButton = document.querySelector('#speak-button');
const stopSpeechButton = document.querySelector('#stop-speech');
const copyButton = document.querySelector('#copy-transcript');

const cues = [];
let currentVideoId = '';
let player;
let playheadTimer;
let lastActiveCueIndex = -1;
let currentTranscript = '';
let activeRequest;

function setStatus(message) {
  statusElement.textContent = message;
}

function setCues(nextCues) {
  cues.splice(0, cues.length, ...nextCues);
  currentTranscript = formatTranscript(cues);
  transcriptElement.replaceChildren();
  cueCountElement.textContent = `${cues.length} caption ${cues.length === 1 ? 'cue' : 'cues'}`;
  speakButton.disabled = cues.length === 0;
  copyButton.disabled = cues.length === 0;

  const fragment = document.createDocumentFragment();
  cues.forEach(cue => {
    const button = document.createElement('button');
    const time = document.createElement('time');
    const text = document.createElement('span');
    button.type = 'button';
    button.className = 'cue';
    button.dataset.start = cue.seconds.start;
    time.textContent = formatTime(cue.seconds.start);
    text.textContent = cue.text
      .join(' ')
      .replace(/<[^>]*>/g, '')
      .trim();
    button.append(time, text);
    fragment.append(button);
  });
  transcriptElement.append(fragment);
  setStatus(`Loaded ${cues.length} caption cues.`);
}

function loadText(text, extension) {
  try {
    setCues(parseCaptionText(text, extension));
  } catch (error) {
    setStatus(error.message);
  }
}

function loadYouTubeApi() {
  if (window.YT?.Player) {
    createPlayer();
    return;
  }
  if (!document.querySelector('script[data-youtube-api]')) {
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.dataset.youtubeApi = 'true';
    script.onerror = () =>
      setStatus(
        'Could not load the YouTube player API. Check your connection and try again.',
      );
    document.head.append(script);
  }
  window.onYouTubeIframeAPIReady = createPlayer;
}

function createPlayer() {
  if (!currentVideoId) return;
  if (player) {
    player.loadVideoById(currentVideoId);
    return;
  }
  player = new window.YT.Player('player', {
    videoId: currentVideoId,
    playerVars: { playsinline: 1, rel: 0 },
    events: {
      onReady: () =>
        setStatus('Video ready. Load its caption file to start studying.'),
      onStateChange: event => {
        window.clearInterval(playheadTimer);
        if (event.data === window.YT.PlayerState.PLAYING) {
          playheadTimer = window.setInterval(updateActiveCue, 400);
        }
      },
      onError: event =>
        setStatus(`YouTube could not play this video (error ${event.data}).`),
    },
  });
}

function updateActiveCue() {
  if (!player || !cues.length) return;
  const time = player.getCurrentTime();
  const active = cues.findIndex(
    cue => cue.seconds.start <= time && cue.seconds.end >= time,
  );
  const nodes = transcriptElement.querySelectorAll('.cue');
  nodes.forEach((node, index) => {
    const isActive = index === active;
    node.classList.toggle('active', isActive);
  });
  if (active >= 0 && active !== lastActiveCueIndex) {
    nodes[active].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  lastActiveCueIndex = active;
}

async function loadAiResponse(task, question = '') {
  if (!cues.length) {
    resultElement.textContent =
      'Load a caption file before using AI study tools.';
    return;
  }
  const apiKey = keyInput.value.trim();
  const model = modelInput.value.trim();
  if (!apiKey || !model) {
    resultElement.textContent =
      'Enter your OpenAI API key and a model name first.';
    keyInput.focus();
    return;
  }

  const tasks = {
    summary:
      'Write a concise, accurate summary of the video transcript. Use clear headings and preserve important details.',
    concepts:
      'List and explain the key concepts, terms, and conclusions in this transcript. Avoid adding information not supported by it.',
    notes:
      'Create useful study notes from this transcript. Organize them with headings, definitions, and the most important details.',
    quiz: 'Create 8 varied quiz questions from this transcript, mixing multiple choice and short answer. Put the answer key at the end.',
    question: `Answer this question using only the transcript: ${question}. If the transcript does not contain the answer, say so plainly.`,
  };
  const instruction = tasks[task];
  if (!instruction) return;

  activeRequest?.abort();
  activeRequest = new AbortController();
  resultElement.textContent = 'Thinking...';
  document.querySelectorAll('.ai-action, #chat-form button').forEach(button => {
    button.disabled = true;
  });

  try {
    const transcript = currentTranscript.slice(0, 90000);
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content:
              'You are a careful study assistant. Ground every answer in the provided transcript. Do not invent quotes, facts, or timestamps.',
          },
          {
            role: 'user',
            content: `${instruction}\n\nTranscript:\n${transcript}`,
          },
        ],
        temperature: 0.3,
      }),
      signal: activeRequest.signal,
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(
        data.error?.message || `AI request failed (${response.status}).`,
      );
    }
    const answer = data.choices?.[0]?.message?.content?.trim();
    if (!answer) throw new Error('The AI returned an empty response.');
    resultElement.textContent = answer;
    if (currentTranscript.length > transcript.length) {
      resultElement.textContent +=
        '\n\nNote: The transcript was shortened to fit the request.';
    }
  } catch (error) {
    if (error.name !== 'AbortError') {
      resultElement.textContent = `Could not get an AI response: ${error.message}`;
    }
  } finally {
    document
      .querySelectorAll('.ai-action, #chat-form button')
      .forEach(button => {
        button.disabled = false;
      });
  }
}

videoForm.addEventListener('submit', event => {
  event.preventDefault();
  const videoId = youtubeVideoId(videoInput.value);
  if (!videoId) {
    setStatus('Enter a valid YouTube video link or 11-character video ID.');
    return;
  }
  currentVideoId = videoId;
  loadYouTubeApi();
  setStatus('Loading YouTube video...');
});

captionForm.addEventListener('submit', async event => {
  event.preventDefault();
  const url = captionUrl.value.trim();
  if (!url) {
    setStatus('Paste a caption file link, or choose a local caption file.');
    return;
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    setStatus('Enter a valid caption file URL.');
    return;
  }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    setStatus('Caption links must use HTTP or HTTPS.');
    return;
  }
  const extension = parsedUrl.pathname.split('.').pop();
  setStatus('Loading caption file...');
  try {
    const response = await fetch(parsedUrl);
    if (!response.ok)
      throw new Error(`Could not load caption file (${response.status}).`);
    loadText(await response.text(), extension);
  } catch (error) {
    setStatus(
      `${error.message} If the site blocks cross-origin requests, download the file and upload it instead.`,
    );
  }
});

captionFile.addEventListener('change', async () => {
  const file = captionFile.files?.[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    setStatus('Caption files must be 5 MB or smaller.');
    captionFile.value = '';
    return;
  }
  const extension = file.name.split('.').pop();
  loadText(await file.text(), extension);
});

transcriptElement.addEventListener('click', event => {
  const cue = event.target.closest('.cue');
  if (cue && player?.seekTo) player.seekTo(Number(cue.dataset.start), true);
});

copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(currentTranscript);
    setStatus('Transcript copied.');
  } catch (error) {
    setStatus(`Could not copy transcript: ${error.message}`);
  }
});

speakButton.addEventListener('click', () => {
  if (!('speechSynthesis' in window)) {
    setStatus('Read-aloud is not supported in this browser.');
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(
    cues.map(cue => cue.text.join(' ')).join('\n'),
  );
  utterance.onstart = () => {
    stopSpeechButton.disabled = false;
  };
  utterance.onend = () => {
    stopSpeechButton.disabled = true;
  };
  utterance.onerror = () => {
    stopSpeechButton.disabled = true;
  };
  window.speechSynthesis.speak(utterance);
});

stopSpeechButton.addEventListener('click', () => {
  window.speechSynthesis.cancel();
  stopSpeechButton.disabled = true;
});

document.querySelectorAll('.ai-action').forEach(button => {
  button.addEventListener('click', () => loadAiResponse(button.dataset.task));
});

document.querySelector('#chat-form').addEventListener('submit', event => {
  event.preventDefault();
  loadAiResponse('question', document.querySelector('#question').value.trim());
});
