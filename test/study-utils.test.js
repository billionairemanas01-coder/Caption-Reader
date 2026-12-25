import { expect } from '@esm-bundle/chai';
import {
  formatTranscript,
  parseCaptionText,
  youtubeVideoId,
} from '../demo/study-utils.js';

describe('study app utilities', () => {
  it('extracts IDs from common YouTube links and accepts a raw ID', () => {
    expect(
      youtubeVideoId('https://www.youtube.com/watch?v=abcdefghijk&t=12'),
    ).to.equal('abcdefghijk');
    expect(youtubeVideoId('https://youtu.be/abcdefghijk')).to.equal(
      'abcdefghijk',
    );
    expect(
      youtubeVideoId('https://www.youtube.com/shorts/abcdefghijk'),
    ).to.equal('abcdefghijk');
    expect(youtubeVideoId('abcdefghijk')).to.equal('abcdefghijk');
    expect(youtubeVideoId('https://example.com/watch?v=abcdefghijk')).to.equal(
      '',
    );
  });

  it('parses caption cues into a timestamped transcript', () => {
    const cues = parseCaptionText(
      'WEBVTT\n\n00:00:01.000 --> 00:00:02.500\nHello <b>there</b>!\n',
      'vtt',
    );
    expect(formatTranscript(cues)).to.equal('[00:00:01] Hello there!');
  });

  it('rejects unsupported files and caption text without cues', () => {
    expect(() => parseCaptionText('captions', 'txt')).to.throw();
    expect(() =>
      parseCaptionText('WEBVTT\n\nNo timestamps here', 'vtt'),
    ).to.throw();
  });
});
