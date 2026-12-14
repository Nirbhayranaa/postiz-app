import { execFileSync } from 'node:child_process';
import { openAsBlob } from 'node:fs';
import { basename } from 'node:path';

const [command, job, clip, destination] = process.argv.slice(2);
const platforms = {
  youtube: ['youtube'], instagram: ['instagram', 'instagram-standalone'], facebook: ['facebook'],
};

function queue(...args) {
  return JSON.parse(execFileSync('python3', [process.env.VICEGRID_QUEUE, job, ...args],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
}

async function api(route, options = {}) {
  const base = new URL(process.env.POSTIZ_API_URL);
  if (base.protocol !== 'https:' && !(base.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))) {
    throw new Error('Use HTTPS or a local Postiz server.');
  }
  if (!process.env.POSTIZ_API_KEY) throw new Error('Set POSTIZ_API_KEY.');
  const response = await fetch(base.href.replace(/\/$/, '') + route, {
    ...options, redirect: 'error',
    headers: { Authorization: process.env.POSTIZ_API_KEY, ...options.headers },
  });
  if (!response.ok) throw new Error(route + ' returned HTTP ' + response.status);
  return response.json();
}

function settings(provider, metadata) {
  if (provider === 'youtube') {
    const title = metadata.title;
    if (!title?.trim() || title.length > 100) throw new Error('Prepare a YouTube title of 1–100 characters.');
    const type = process.env.YOUTUBE_VISIBILITY || 'private';
    if (!['private', 'unlisted', 'public'].includes(type)) throw new Error('Invalid YOUTUBE_VISIBILITY.');
    return { __type: provider, title, type };
  }
  return { __type: provider, post_type: 'post' };
}

async function main() {
  if (!['channels', 'preview', 'submit'].includes(command)) {
    throw new Error('Usage: publish.mjs channels | preview JOB CLIP DESTINATION | submit JOB CLIP DESTINATION');
  }
  const channels = await api('/integrations');
  if (command === 'channels') {
    console.table(channels.map(({ id, identifier, name, disabled }) => ({ id, identifier, name, disabled })));
    return;
  }
  if (!/^(vicegrid|whatsnext)-(youtube|instagram|facebook)$/.test(destination) || !job || !clip ||
      !process.env.VICEGRID_QUEUE) throw new Error('Supply JOB, CLIP, DESTINATION and set VICEGRID_QUEUE.');
  const mapping = JSON.parse(process.env.POSTIZ_DESTINATIONS || '{}');
  const id = mapping[destination];
  const channel = channels.find(c => c.id === id && !c.disabled);
  if (!channel || !platforms[destination.split('-')[1]].includes(channel.identifier) ||
      Object.values(mapping).filter(value => value === id).length !== 1) {
    throw new Error('Map this destination to a unique, enabled account on the matching platform.');
  }
  const row = queue('list').find(r => r.clip_id === clip && r.destination === destination && r.status === 'ready');
  if (!row) throw new Error('No ready queue entry matches.');
  const metadata = JSON.parse(row.metadata);
  console.log({ destination, account: channel.name, id, asset: row.asset, caption: metadata.caption,
    settings: settings(channel.identifier, metadata) });
  if (command === 'preview') return;

  // begin checks the prepared MP4 digest and atomically claims this destination.
  const prepared = queue('begin', clip, destination);
  const postSettings = settings(channel.identifier, prepared.metadata);
  const form = new FormData();
  form.set('file', await openAsBlob(prepared.asset, { type: 'video/mp4' }), basename(prepared.asset));
  const media = await api('/upload', { method: 'POST', body: form });
  if (!media.id || !media.path) throw new Error('Upload returned no media ID or path.');
  const payload = { type: 'now', shortLink: false, date: new Date().toISOString(), tags: [],
    posts: [{ integration: { id }, settings: postSettings,
      value: [{ content: prepared.metadata.caption, image: [{ id: media.id, path: media.path }] }] }] };
  const receipt = await api('/posts', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload) });
  console.log('Postiz submission receipt:', JSON.stringify(receipt));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
