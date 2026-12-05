<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

require_once __DIR__ . '/UserAssets.php';

/**
 * YOUR ANIMATIONS — the animated SVGs you create or edit in Widget Studio's animation editor (the bundled ones in assets/animations/
 * are never written: editing one saves a copy here).
 *
 * Storage   <private>/animations/index.json   { items: [{ id, name, created, updated, rev, bytes, prev }] }  (written under a lock)
 *           <private>/animations/<id>.svg        the current version (CLEANED)
 *           <private>/animations/<id>.prev.svg   the previously saved version (Revert swaps them)
 * Id        32 lowercase hex (random); a name is plain text (1–60 characters).
 * EVERY save is cleaned server-side (UserAssets::sanitizeSvg: no script, foreignObject, embedded documents, event handlers, outside
 * links or url(), @import, no DOCTYPE / entities) and checked against the LIMITS below — the editor cannot write anything else: the
 * browser's own cleaning is only a preview of this one. What was removed is reported (`removed`), so the editor can say so.
 * Reference a widget stores: "api/animations.php?id=<id>&svg=1" (served with the sandbox CSP, revalidated: an edit shows at once).
 */
final class Animations
{
    public const MAX_BYTES = 2 * 1024 * 1024;
    public const MAX_ELEMENTS = 6000;
    public const MAX_DEPTH = 48;
    public const MAX_ITEMS = 300;
    public const ID = '/^[0-9a-f]{32}$/';

    public static function dir(): ?string
    {
        $p = Paths::dataDir();
        if ($p === null) {
            return null;
        }
        $d = $p . DIRECTORY_SEPARATOR . 'animations';
        if (!is_dir($d) && !@mkdir($d, 0700, true) && !is_dir($d)) {
            return null;
        }
        return $d;
    }

    public static function ref(string $id): string
    {
        return 'api/animations.php?id=' . $id . '&svg=1';
    }

    /* ------------------------------------------------------------------ cleaning + limits */

    /**
     * The CLEANED SVG, or null + $why ('too_large' | 'not_svg' | 'too_complex'). $removed counts what the cleaning took out.
     * @param array<string,int> $removed
     */
    public static function clean(string $svg, ?string &$why = null, array &$removed = []): ?string
    {
        if (strlen($svg) > self::MAX_BYTES) {
            $why = 'too_large';
            return null;
        }
        $removed = [
            'scripts' => preg_match_all('/<\s*script\b/i', $svg),
            'event_handlers' => preg_match_all('/\son[a-z]+\s*=/i', $svg),
            'embedded_content' => preg_match_all('/<\s*(foreignObject|iframe|object|embed|audio|video)\b/i', $svg),
            'outside_links' => preg_match_all('/(?:xlink:)?href\s*=\s*["\'](?!#|data:image\/(?:png|jpeg|gif|webp);base64,)[^"\']+["\']/i', $svg)
                + preg_match_all('/url\(\s*["\']?(?!#|data:image\/)(?:https?:|\/\/|[a-z]+:)/i', $svg) + preg_match_all('/@import/i', $svg),
        ];
        $removed = array_filter($removed);
        $out = UserAssets::sanitizeSvg($svg);
        if ($out === null) {
            $why = 'not_svg';
            return null;
        }
        // COMPLEXITY: element count and nesting depth (an editor never needs more; a pathological file is refused, not truncated)
        $doc = new DOMDocument();
        $prev = libxml_use_internal_errors(true);
        $doc->loadXML($out, LIBXML_NONET | LIBXML_COMPACT);
        libxml_clear_errors();
        libxml_use_internal_errors($prev);
        $count = 0;
        $deep = 0;
        $walk = static function (DOMNode $n, int $d) use (&$walk, &$count, &$deep): void {
            foreach ($n->childNodes as $c) {
                if ($c instanceof DOMElement) {
                    $count++;
                    $deep = max($deep, $d + 1);
                    $walk($c, $d + 1);
                }
            }
        };
        if ($doc->documentElement) {
            $walk($doc->documentElement, 0);
        }
        if ($count > self::MAX_ELEMENTS || $deep > self::MAX_DEPTH) {
            $why = 'too_complex';
            return null;
        }
        return $out;
    }

    /* ------------------------------------------------------------------ the index */

    /** @return list<array> */
    public static function list(): array
    {
        $d = self::dir();
        if ($d === null || !is_file($d . '/index.json')) {
            return [];
        }
        $j = json_decode((string) @file_get_contents($d . '/index.json'), true);
        $items = is_array($j) && is_array($j['items'] ?? null) ? $j['items'] : [];
        return array_values(array_filter($items, static fn ($i) => is_array($i) && is_string($i['id'] ?? null) && preg_match(self::ID, $i['id']) && is_file($d . '/' . $i['id'] . '.svg')));
    }

    private static function locked(callable $fn): mixed
    {
        $d = self::dir();
        if ($d === null) {
            return null;
        }
        $lock = @fopen($d . '/.lock', 'c');
        if ($lock === false || !flock($lock, LOCK_EX)) {
            return null;
        }
        try {
            return $fn($d);
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    private static function writeIndex(string $d, array $items): bool
    {
        $tmp = $d . '/index.json.' . bin2hex(random_bytes(4)) . '.tmp';
        if (@file_put_contents($tmp, json_encode(['items' => array_values($items)], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)) === false) {
            @unlink($tmp);
            return false;
        }
        @chmod($tmp, 0600);
        return @rename($tmp, $d . '/index.json');
    }

    private static function name(mixed $v): ?string
    {
        if (!is_string($v)) {
            return null;
        }
        $t = trim(preg_replace('/\s+/u', ' ', strip_tags($v)) ?? '');
        $t = str_replace(['<', '>'], '', $t);
        return $t === '' ? null : mb_substr($t, 0, 60);
    }

    private static function writeFile(string $f, string $svg): bool
    {
        $tmp = $f . '.' . bin2hex(random_bytes(4)) . '.tmp';
        if (@file_put_contents($tmp, $svg) === false) {
            @unlink($tmp);
            return false;
        }
        @chmod($tmp, 0600);
        return @rename($tmp, $f);
    }

    /** one animation with its source: { id, name, svg, updated, rev, hasPrevious } */
    public static function get(string $id): ?array
    {
        if (!preg_match(self::ID, $id) || ($d = self::dir()) === null) {
            return null;
        }
        foreach (self::list() as $i) {
            if ($i['id'] === $id) {
                return $i + ['svg' => (string) @file_get_contents($d . '/' . $id . '.svg'), 'hasPrevious' => is_file($d . '/' . $id . '.prev.svg')];
            }
        }
        return null;
    }

    /** the cleaned file to serve: [path, etag] */
    public static function file(string $id): ?array
    {
        if (!preg_match(self::ID, $id) || ($d = self::dir()) === null || !is_file($d . '/' . $id . '.svg')) {
            return null;
        }
        foreach (self::list() as $i) {
            if ($i['id'] === $id) {
                return [$d . '/' . $id . '.svg', '"' . $id . '-' . (int) ($i['rev'] ?? 1) . '"'];
            }
        }
        return null;
    }

    /* ------------------------------------------------------------------ changes */

    /** SAVE: a new animation (id null) or a new version of one (the previous version is kept for Revert) */
    public static function save(?string $id, mixed $name, mixed $svg): array
    {
        if (!is_string($svg)) {
            return ['ok' => false, 'error' => 'not_svg'];
        }
        $why = null;
        $removed = [];
        $clean = self::clean($svg, $why, $removed);
        if ($clean === null) {
            return ['ok' => false, 'error' => $why];
        }
        $nm = self::name($name);
        $r = self::locked(static function (string $d) use ($id, $nm, $clean, $removed) {
            $items = self::list();
            $now = gmdate('Y-m-d\TH:i:s\Z');
            if ($id === null) {
                if (count($items) >= self::MAX_ITEMS) {
                    return ['ok' => false, 'error' => 'too_many'];
                }
                $id = bin2hex(random_bytes(16));
                if (!self::writeFile($d . '/' . $id . '.svg', $clean)) {
                    return ['ok' => false, 'error' => 'write_failed'];
                }
                $items[] = ['id' => $id, 'name' => $nm ?? 'My animation', 'created' => $now, 'updated' => $now, 'rev' => 1, 'bytes' => strlen($clean)];
            } else {
                $k = array_search($id, array_column($items, 'id'), true);
                if (!is_string($id) || !preg_match(self::ID, $id) || $k === false) {
                    return ['ok' => false, 'error' => 'not_found'];
                }
                @copy($d . '/' . $id . '.svg', $d . '/' . $id . '.prev.svg');
                @chmod($d . '/' . $id . '.prev.svg', 0600);
                if (!self::writeFile($d . '/' . $id . '.svg', $clean)) {
                    return ['ok' => false, 'error' => 'write_failed'];
                }
                $items[$k] = ['name' => $nm ?? $items[$k]['name']] + ['updated' => $now, 'rev' => (int) ($items[$k]['rev'] ?? 1) + 1, 'bytes' => strlen($clean)] + $items[$k];
            }
            self::writeIndex($d, $items);
            return ['ok' => true, 'item' => self::get($id), 'ref' => self::ref($id), 'removed' => $removed];
        });
        return $r ?? ['ok' => false, 'error' => 'storage_unavailable'];
    }

    public static function rename(mixed $id, mixed $name): array
    {
        $nm = self::name($name);
        if (!is_string($id) || !preg_match(self::ID, $id) || $nm === null) {
            return ['ok' => false, 'error' => 'bad_request'];
        }
        $r = self::locked(static function (string $d) use ($id, $nm) {
            $items = self::list();
            $k = array_search($id, array_column($items, 'id'), true);
            if ($k === false) {
                return ['ok' => false, 'error' => 'not_found'];
            }
            $items[$k]['name'] = $nm;
            self::writeIndex($d, $items);
            return ['ok' => true, 'item' => $items[$k]];
        });
        return $r ?? ['ok' => false, 'error' => 'storage_unavailable'];
    }

    public static function duplicate(mixed $id): array
    {
        $a = is_string($id) ? self::get($id) : null;
        if ($a === null) {
            return ['ok' => false, 'error' => 'not_found'];
        }
        return self::save(null, mb_substr($a['name'] . ' (copy)', 0, 60), $a['svg']);
    }

    /** REVERT: back to the previously saved version (the current one becomes the previous: a revert can be reverted) */
    public static function revert(mixed $id): array
    {
        if (!is_string($id) || !preg_match(self::ID, $id)) {
            return ['ok' => false, 'error' => 'bad_request'];
        }
        $r = self::locked(static function (string $d) use ($id) {
            $items = self::list();
            $k = array_search($id, array_column($items, 'id'), true);
            $cur = $d . '/' . $id . '.svg';
            $prev = $d . '/' . $id . '.prev.svg';
            if ($k === false || !is_file($prev)) {
                return ['ok' => false, 'error' => 'no_previous'];
            }
            $tmp = $d . '/' . $id . '.swap';
            if (!@rename($cur, $tmp) || !@rename($prev, $cur) || !@rename($tmp, $prev)) {
                return ['ok' => false, 'error' => 'write_failed'];
            }
            $items[$k]['updated'] = gmdate('Y-m-d\TH:i:s\Z');
            $items[$k]['rev'] = (int) ($items[$k]['rev'] ?? 1) + 1;
            $items[$k]['bytes'] = (int) @filesize($cur);
            self::writeIndex($d, $items);
            return ['ok' => true, 'item' => self::get($id)];
        });
        return $r ?? ['ok' => false, 'error' => 'storage_unavailable'];
    }

    /** DELETE — the caller has checked that no saved dashboard or Studio widget uses it (or the user confirmed) */
    public static function delete(mixed $id): array
    {
        if (!is_string($id) || !preg_match(self::ID, $id)) {
            return ['ok' => false, 'error' => 'bad_request'];
        }
        $r = self::locked(static function (string $d) use ($id) {
            $items = self::list();
            $left = array_values(array_filter($items, static fn ($i) => $i['id'] !== $id));
            if (count($left) === count($items)) {
                return ['ok' => false, 'error' => 'not_found'];
            }
            @unlink($d . '/' . $id . '.svg');
            @unlink($d . '/' . $id . '.prev.svg');
            self::writeIndex($d, $left);
            return ['ok' => true];
        });
        return $r ?? ['ok' => false, 'error' => 'storage_unavailable'];
    }
}
