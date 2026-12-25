import { parseVTT } from '../src/utilities/parsers.js';

export function youtubeVideoId(value) {
  const input = value.trim();
  if (/^[\w-]{11}$/.test(input)) return input;

  try {
    const url = new URL(input);
    if (url.hostname === 'youtu.be' || url.hostname.endsWith('.youtu.be')) {
      return url.pathname.split('/').filter(Boolean)[0] || '';
    }
    if (
      url.hostname === 'youtube.com' ||
      url.hostname.endsWith('.youtube.com')
    ) {
      const path = url.pathname.split('/').filter(Boolean);
      if (url.pathname === '/watch') return url.searchParams.get('v') || '';
      if (['embed', 'shorts', 'live'].includes(path[0])) return path[1] || '';
    }
  } catch {
    return '';
  }
  return '';
}

export function parseCaptionText(text, extension) {
  const type = extension.toLowerCase().replace(/^\./, '');
  if (!['vtt', 'srt'].includes(type)) {
    throw new Error('Choose a WebVTT (.vtt) or SubRip (.srt) caption file.');
  }
  const normalized = text.replace(/\r\n?/g, '\n').trimEnd();
  const parsed = parseVTT(`${normalized}\n\n`, type);
  const cues = parsed.cues.filter(
    cue => Number.isFinite(cue.seconds?.start) && cue.text?.join('').trim(),
  );
  if (!cues.length) {
    throw new Error('No readable caption cues were found in that file.');
  }
  return cues;
}

export function formatTranscript(cues) {
  return cues
    .map(
      cue =>
        `[${formatTime(cue.seconds.start)}] ${cue.text
          .join(' ')
          .replace(/<[^>]*>/g, '')
          .trim()}`,
    )
    .filter(line => !line.endsWith(']'))
    .join('\n');
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  return [hours, minutes, remainder]
    .map(part => String(part).padStart(2, '0'))
    .join(':');
}
