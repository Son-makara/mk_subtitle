/**
 * audio_aligner.js
 * Utility to detect and resolve audio speech collisions (overlaps) between consecutive subtitle lines.
 */

/**
 * Computes which subtitle lines have audio extending into the next line's audio playback.
 * @param {Array} items - Subtitle items
 * @returns {{ overlapMap: Object, totalOverlaps: number }}
 */
export function computeAudioOverlaps(items) {
  if (!items || items.length < 2) {
    return { overlapMap: {}, totalOverlaps: 0 };
  }

  // Filter and sort items that have ready audio by their actual audio start time
  const audioItems = items
    .filter((it) => (it.audio_url || it.audio_status === 'ready') && it.audio_duration)
    .map((it) => {
      const start = it.audio_start !== undefined && it.audio_start !== null ? Number(it.audio_start) : Number(it.start_time);
      const dur = Number(it.audio_duration) || Math.max(0.5, Number(it.end_time) - Number(it.start_time));
      const end = it.audio_end !== undefined && it.audio_end !== null ? Number(it.audio_end) : (start + dur);
      return { id: it.id, index: it.index, start, end, dur };
    })
    .sort((a, b) => a.start - b.start);

  const overlapMap = {};
  let totalOverlaps = 0;

  for (let i = 0; i < audioItems.length - 1; i++) {
    const curr = audioItems[i];
    const next = audioItems[i + 1];

    // If current audio ends after next audio begins (margin of 0.05s)
    if (curr.end > next.start + 0.05) {
      const diff = Number((curr.end - next.start).toFixed(2));
      overlapMap[curr.id] = {
        hasOverlap: true,
        overlapSec: diff,
        nextIndex: next.index || (i + 2),
        nextId: next.id
      };
      totalOverlaps++;
    }
  }

  return { overlapMap, totalOverlaps };
}

/**
 * Ripple Chaining / Non-Overlapping Alignment:
 * Chains audio start times so that when audio line A is long and extends into line B,
 * line B is pushed to start right after line A ends (plus a small gap).
 * This guarantees that EVERY sentence finishes speaking 100% of its words and is NEVER cut off!
 * @param {Array} items - Subtitle items
 * @param {number} gapSec - Natural pause between lines (default 0.05s)
 * @returns {Array} - Subtitle items array with ripple-aligned audio_start and audio_end
 */
export function autoFixAudioOverlaps(items, gapSec = 0.05) {
  if (!items || items.length === 0) return items;

  // Sort chronological by original start_time
  const sorted = [...items].sort((a, b) => Number(a.start_time) - Number(b.start_time));
  const idToNewTime = {};

  let lastAudioEnd = 0;
  for (const item of sorted) {
    if (!item.audio_url && item.audio_status !== 'ready') continue;
    const dur = item.audio_duration
      ? Number(item.audio_duration)
      : Math.max(0.5, Number(item.end_time) - Number(item.start_time));
    const origStart = Number(item.start_time);

    let start = origStart;
    if (lastAudioEnd > 0 && origStart < lastAudioEnd) {
      start = Number((lastAudioEnd + gapSec).toFixed(2));
    }
    const end = Number((start + dur).toFixed(2));
    lastAudioEnd = end;
    idToNewTime[item.id] = { start, end };
  }

  return items.map((item) => {
    if (idToNewTime[item.id]) {
      return {
        ...item,
        audio_start: idToNewTime[item.id].start,
        audio_end: idToNewTime[item.id].end
      };
    }
    return item;
  });
}

export const rippleAlignAudio = autoFixAudioOverlaps;

/**
 * Resets audio playback positions back to match each subtitle line's original start_time.
 * @param {Array} items
 * @returns {Array}
 */
export function resetAudioAlignment(items) {
  if (!items) return items;
  return items.map((item) => {
    if (!item.audio_url && item.audio_status !== 'ready') return item;
    const dur = item.audio_duration || Math.max(0.5, Number(item.end_time) - Number(item.start_time));
    const start = Number(item.start_time);
    return {
      ...item,
      audio_start: start,
      audio_end: Number((start + dur).toFixed(2))
    };
  });
}
