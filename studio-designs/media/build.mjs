/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// MEDIA — a Studio Design tile (studio-designs/_kit/tile.mjs): what is playing (title and artist), a glow while it plays, Previous ·
// Play/Pause · Next. Any media_player.* entity.   node studio-designs/media/build.mjs
import { tile, publish } from '../_kit/tile.mjs';
publish(new URL('.', import.meta.url).pathname, tile({
  seed: 0x49, name: 'Media', title: 'Music', subtitle: 'Living room', icon: 'mdi:speaker', photo: 'assets/img/library/rooms/music-room.webp', tint: '#ec4899', category: 'media',
  description: 'A media player: the title and artist, a glow while it plays, and Previous, Play/Pause and Next.',
  sources: [{ label: 'Player', family: 'media_player', preview: 'media_player.living_room', props: [{ key: 'state', name: 'State' }, { key: 'title', name: 'Title', read: 'derived', attribute: 'title' },
    { key: 'artist', name: 'Artist', read: 'derived', attribute: 'artist' }] }],
  idle: { text: 'Off', icon: 'mdi:power', tone: 'neutral' },
  modes: [{ key: 'idle', name: 'Idle', prop: 'state', words: 'idle, standby, on', pill: { text: 'Idle', icon: 'mdi:speaker', tone: 'neutral' } },
    { key: 'paused', name: 'Paused', prop: 'state', words: 'paused', pill: { text: 'Paused', icon: 'mdi:pause', tone: 'info' } },
    { key: 'playing', name: 'Playing', prop: 'state', words: 'playing', pill: { text: 'Playing', icon: 'mdi:play', tone: 'accent' } }],
  hero: { icon: 'mdi:music-note', color: '#ec4899', size: 104, rules: [['playing', { icon: 'mdi:music' }]], glow: { rules: [['playing', { run: 'always' }]], opacity: 55 } },
  big: { prop: 'title', size: 20, fallback: 'Nothing playing', label: '', labelProp: 'artist', value: 'Blue in Green' , labelValue: 'Miles Davis' },
  row: { kind: 'buttons', items: [{ label: 'Previous', icon: 'mdi:skip-previous', prop: 'state', action: 'previous' }, { label: 'Play', icon: 'mdi:play-pause', prop: 'state', action: 'play_pause', primary: true },
    { label: 'Next', icon: 'mdi:skip-next', prop: 'state', action: 'next' }] },
}), { key: 'media', modesText: 'Idle (idle, standby, on) · Paused · Playing — otherwise Off' });
