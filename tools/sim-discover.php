<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */
// The SIMULATED HOME as the dashboard generator sees it (api/ha_entities.php with the simulated home): { ok, entities, areas } on stdout.
// Used by tools/build-iniq.mjs. php tools/sim-discover.php
declare(strict_types=1);
define('IQ_GATED', true);
$_SERVER['HTTP_X_INIQDASH_SIMULATED'] = '1';
require dirname(__DIR__) . '/server/bootstrap.php';
ob_start();
require_once dirname(__DIR__) . '/server/ha/endpoint.php';
ob_end_clean();
echo json_encode(['ok' => true] + iq_ha()->discover(true), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
