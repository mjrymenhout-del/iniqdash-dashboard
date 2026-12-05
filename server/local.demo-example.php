<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

/*
 * EXAMPLE — the deployment settings of a HOSTED PUBLIC DEMO (docs/hosted-demo.md). This file itself is never read.
 *
 * To use it: copy it to server/local.php (in this same folder) and change the private_dir line. Every other value below is the default and
 * may be left out; change one to tune the demo, no source code is touched. Never put a password, token or Home Assistant address here.
 *
 * A demo installation must be SEPARATE from your own INIQDASH: its own website folder, its own private folder (below), its own
 * scheduled cleanup task. Its private folder must be new and empty: the demo refuses to run in a folder that holds an account or a Home
 * Assistant connection.
 */
return [
    // the demo's OWN private folder: an absolute path OUTSIDE the website, created empty beforehand (see docs/hosted-demo.md)
    'private_dir' => '/absolute/path/to/iniqdash-demo-private',

    'public_demo' => [
        'enabled'               => true,

        // lifetimes (minutes): first period, each extension, the warning before the end, the maximum in total (extensions included)
        'initial_minutes'       => 60,
        'extend_minutes'        => 60,
        'warning_minutes'       => 5,
        'max_minutes'           => 240,

        // resources
        'max_sessions'          => 100,    // demos running at the same time; beyond: "Our demo is currently busy"
        'create_per_ip'         => 20,     // new demos per address …
        'create_window_minutes' => 60,     // … in this window (offices and mobile networks share addresses: keep it generous)
        'quota_mb'              => 10,     // disk space of one demo (the official demo uses about 0.1 MB)
        'max_dashboards'        => 10,
        'max_widgets'           => 600,    // per dashboard (the official demo has about 180)
        'max_studio_widgets'    => 50,
        'max_uploads'           => 10,
        'upload_max_kb'         => 1024,
        'requests_per_minute'   => 600,    // API requests of one demo (an open page polls a few times a minute)
        'writes_per_minute'     => 120,

        // cleanup: demos removed per run at most; the optional cleanup URL (demo-cron.php?key=…) needs a random key of 32+ characters
        'cleanup_batch'         => 200,
        'cron_key'              => '',

        // your private statistics page (demo-stats.php?key=…): put a random key of 32+ characters here; empty = no page
        'stats_key'             => '',

        // links shown to visitors (https only)
        'github_url'            => 'https://github.com/mjrymenhout-del/iniqdash-dashboard',
        'download_url'          => 'https://github.com/mjrymenhout-del/iniqdash-dashboard/releases',
        'support_url'           => 'https://buymeacoffee.com/iniqdash',
    ],
];
