<?php
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 * Copyright © 2026 Marcel Rymenhout and IniqDash contributors */

declare(strict_types=1);

/**
 * THE SIMULATED HOME'S REGISTRIES AND SMART DISCOVERY SCENARIOS — so the online demo (and a simulated-home dashboard) runs the REAL
 * Smart Discovery: the same scan, comparison, recommendations and dashboard update as a real Home Assistant, only against this fictional
 * home. Nothing here reaches a real Home Assistant.
 *
 * Registries: Home Assistant's entity / device / area registry lists (config/entity_registry/list …) derived from the simulated home.
 * Entities are grouped into DEVICES the way integrations do (the car's sensors, the washing machine's state / time / progress, a room's
 * temperature + humidity sensor, a door's lock + contact + battery). Registry entry ids are stable hashes of the ORIGINAL entity id, so a
 * renamed entity keeps its registry id — exactly what Home Assistant does.
 *
 * SCENARIOS (per visitor, stored with the simulated state under "__discovery"; a demo reset removes them with everything else):
 *   new         a new Laundry room area with a washing machine (state, programme, time left, progress, power, energy) and a ceiling light,
 *               a new reading light in the bedroom, a new temperature + humidity sensor in the hallway, a smart plug with power metering
 *   rename      light.demo_living_ceiling → light.demo_living_room_ceiling (the same registry entry: a rename, not a new light)
 *   move        the dining room's climate sensor is moved to the kitchen
 *   remove      the bathroom's extractor fan switch is removed from Home Assistant
 *   capability  the washing machine gains a power sensor (a new entity on an existing device) and the office desk lamp gains full colour (RGB)
 */
final class SimDiscovery
{
    public const SCENARIOS = ['new', 'rename', 'move', 'remove', 'capability'];
    private const AREAS_NEW = [['demo_laundry', 'Laundry room']];
    private const RENAME = ['light.demo_living_ceiling' => 'light.demo_living_room_ceiling'];
    private const REMOVE = ['switch.demo_extractor'];
    private const MOVE = ['dev_demo_dining_climate' => 'demo_kitchen'];

    /** the scenarios this visitor switched on */
    public static function active(array $ov): array
    {
        $s = $ov['__discovery'] ?? null;
        return is_array($s) ? array_values(array_intersect(self::SCENARIOS, $s)) : [];
    }

    /** the areas of the simulated home now ([id, name]) */
    public static function areas(array $ov): array
    {
        return array_merge(SimHome::AREAS, in_array('new', self::active($ov), true) ? self::AREAS_NEW : []);
    }

    /** what the scenarios add to the home: [id, state, attributes, area] */
    private static function added(array $on): array
    {
        $out = [];
        if (in_array('new', $on, true)) {
            $out[] = ['sensor.demo_laundry_washer_state', 'running', ['friendly_name' => 'Laundry washer', 'device_class' => 'enum', 'options' => ['idle', 'running', 'finished'], 'icon' => 'mdi:washing-machine'], 'demo_laundry'];
            $out[] = ['sensor.demo_laundry_washer_program', 'Cotton 60°', ['friendly_name' => 'Laundry washer programme', 'icon' => 'mdi:tshirt-crew-outline'], 'demo_laundry'];
            $out[] = ['sensor.demo_laundry_washer_remaining', '48', ['friendly_name' => 'Laundry washer time left', 'unit_of_measurement' => 'min', 'device_class' => 'duration'], 'demo_laundry'];
            $out[] = ['sensor.demo_laundry_washer_progress', '41', ['friendly_name' => 'Laundry washer progress', 'unit_of_measurement' => '%', 'state_class' => 'measurement'], 'demo_laundry'];
            $out[] = ['sensor.demo_laundry_washer_power', '412', ['friendly_name' => 'Laundry washer power', 'unit_of_measurement' => 'W', 'device_class' => 'power', 'state_class' => 'measurement'], 'demo_laundry'];
            $out[] = ['sensor.demo_laundry_washer_energy', '0.62', ['friendly_name' => 'Laundry washer energy', 'unit_of_measurement' => 'kWh', 'device_class' => 'energy', 'state_class' => 'total_increasing'], 'demo_laundry'];
            $out[] = ['light.demo_laundry_ceiling', 'off', ['friendly_name' => 'Laundry ceiling', 'supported_color_modes' => ['brightness'], 'color_mode' => null, 'brightness' => null, 'supported_features' => 0], 'demo_laundry'];
            $out[] = ['light.demo_bedroom_reading', 'on', ['friendly_name' => 'Bedroom reading light', 'supported_color_modes' => ['color_temp'], 'color_mode' => 'color_temp', 'brightness' => 160,
                'color_temp_kelvin' => 2900, 'min_color_temp_kelvin' => 2200, 'max_color_temp_kelvin' => 6500, 'supported_features' => 0], 'demo_bedroom'];
            $out[] = ['sensor.demo_hall_temperature', '19.4', ['friendly_name' => 'Hallway temperature', 'unit_of_measurement' => '°C', 'device_class' => 'temperature', 'state_class' => 'measurement'], 'demo_hall'];
            $out[] = ['sensor.demo_hall_humidity', '52', ['friendly_name' => 'Hallway humidity', 'unit_of_measurement' => '%', 'device_class' => 'humidity', 'state_class' => 'measurement'], 'demo_hall'];
            $out[] = ['switch.demo_office_plug', 'on', ['friendly_name' => 'Office printer plug', 'icon' => 'mdi:power-socket-eu'], 'demo_office'];
            $out[] = ['sensor.demo_office_plug_power', '23.6', ['friendly_name' => 'Office printer plug power', 'unit_of_measurement' => 'W', 'device_class' => 'power', 'state_class' => 'measurement'], 'demo_office'];
        }
        if (in_array('capability', $on, true)) {
            $out[] = ['sensor.demo_washer_power', '1840', ['friendly_name' => 'Washing machine power', 'unit_of_measurement' => 'W', 'device_class' => 'power', 'state_class' => 'measurement'], 'demo_bathroom'];
        }
        return $out;
    }

    /** apply the visitor's scenarios to the simulated world (id → REST state + _area) */
    public static function apply(array $world, array $ov): array
    {
        $on = self::active($ov);
        if ($on === []) {
            return $world;
        }
        $iso = gmdate('Y-m-d\TH:i:s', time() - 120) . '.000000+00:00';
        foreach (self::added($on) as [$id, $state, $attrs, $area]) {
            $o = $ov[$id] ?? null;                          // switched / changed by the visitor since
            if (is_array($o)) {
                $state = (string) ($o['state'] ?? $state);
                $attrs = array_replace($attrs, is_array($o['attributes'] ?? null) ? $o['attributes'] : []);
            }
            $world[$id] = ['entity_id' => $id, 'state' => $state, 'attributes' => $attrs, 'last_changed' => $iso, 'last_updated' => $iso, 'last_reported' => $iso, '_area' => $area];
        }
        if (in_array('rename', $on, true)) {
            foreach (self::RENAME as $old => $new) {
                if (isset($world[$old])) {
                    $e = $world[$old];
                    $e['entity_id'] = $new;
                    $o = $ov[$new] ?? null;
                    if (is_array($o)) {
                        $e['state'] = (string) ($o['state'] ?? $e['state']);
                        $e['attributes'] = array_replace($e['attributes'], is_array($o['attributes'] ?? null) ? $o['attributes'] : []);
                    }
                    unset($world[$old]);
                    $world[$new] = $e;
                }
            }
        }
        if (in_array('remove', $on, true)) {
            foreach (self::REMOVE as $id) {
                unset($world[$id]);
            }
        }
        if (in_array('move', $on, true)) {
            foreach ($world as $id => $e) {
                if (isset(self::MOVE[self::deviceOf($id)])) {
                    $world[$id]['_area'] = self::MOVE[self::deviceOf($id)];
                }
            }
        }
        if (in_array('capability', $on, true) && isset($world['light.demo_office_desk'])) {
            $a = &$world['light.demo_office_desk']['attributes'];
            $a['supported_color_modes'] = ['color_temp', 'hs'];
            $a += ['hs_color' => null];
            unset($a);
        }
        return $world;
    }

    /** the entity id a (possibly renamed) entity had originally: its registry identity */
    private static function original(string $id): string
    {
        $f = array_flip(self::RENAME);
        return $f[$id] ?? $id;
    }

    /** which DEVICE an entity belongs to (null: none — scenes, people, calendars, helpers) */
    public static function deviceOf(string $id): ?string
    {
        [$dom, $obj] = explode('.', self::original($id), 2) + [1 => ''];
        if (in_array($dom, ['scene', 'script', 'person', 'calendar', 'todo', 'zone', 'sun', 'input_boolean', 'button'], true) || $obj === 'demo_sim_midday') {
            return null;
        }
        $rules = [
            '/^(demo_(?:car|van|washer|dishwasher|dryer|robot|laundry_washer|office_plug))(?:_|$)/' => '$1',
            '/^(hon_washer)_/' => '$1',
            '/^(showcase_(?:robot|ceiling_fan|dryer|air_fryer|dishwasher|coffee_machine))(?:_|$)/' => '$1',
            '/^demo_energy_battery/' => 'demo_home_battery',
            '/^demo_energy_(solar|forecast)/' => 'demo_solar_inverter',
            '/^demo_energy_/' => 'demo_energy_meter',
            '/^(demo_[a-z]+)_(temperature|humidity)$/' => '$1_climate',
            '/^(demo_[a-z_]+?)_battery$/' => '$1',
            '/^demo_robot_battery$/' => 'demo_robot',
        ];
        foreach ($rules as $re => $to) {
            if (preg_match($re, $obj, $m)) {
                return 'dev_' . str_replace('$1', $m[1] ?? '', $to);
            }
        }
        return 'dev_' . $obj;
    }

    private static function name(string $dev, array $members): string
    {
        $named = ['dev_demo_car' => 'City car', 'dev_demo_van' => 'Van', 'dev_demo_washer' => 'Washing machine', 'dev_demo_dishwasher' => 'Dishwasher', 'dev_demo_dryer' => 'Tumble dryer',
            'dev_demo_robot' => 'Robot vacuum', 'dev_demo_laundry_washer' => 'Laundry washer', 'dev_demo_office_plug' => 'Office printer plug', 'dev_demo_home_battery' => 'Home battery',
            'dev_demo_solar_inverter' => 'Solar inverter', 'dev_demo_energy_meter' => 'Energy meter', 'dev_hon_washer' => 'Haier washing machine', 'dev_showcase_robot' => 'Robot vacuum', 'dev_showcase_ceiling_fan' => 'Ceiling fan',
            'dev_showcase_dryer' => 'Tumble dryer', 'dev_showcase_air_fryer' => 'Air fryer', 'dev_showcase_dishwasher' => 'Dishwasher', 'dev_showcase_coffee_machine' => 'Coffee machine'];
        if (isset($named[$dev])) {
            return $named[$dev];
        }
        if (str_ends_with($dev, '_climate')) {
            $first = $members[0]['attributes']['friendly_name'] ?? '';
            return trim(preg_replace('/\s*(temperature|humidity)$/i', '', (string) $first) . ' climate sensor');
        }
        return (string) ($members[0]['attributes']['friendly_name'] ?? $dev);
    }

    /** Home Assistant's three registry lists for the current simulated world */
    public static function registries(array $world, array $ov): array
    {
        $areas = [];
        foreach (self::areas($ov) as [$id, $name]) {
            $areas[] = ['area_id' => $id, 'name' => $name, 'floor_id' => null, 'icon' => null, 'picture' => null, 'aliases' => []];
        }
        $byDev = [];
        foreach ($world as $id => $e) {
            $d = self::deviceOf($id);
            if ($d !== null) {
                $byDev[$d][] = $e;
            }
        }
        $devices = [];
        $devArea = [];
        foreach ($byDev as $d => $members) {
            $votes = array_count_values(array_filter(array_map(static fn ($e) => $e['_area'] ?? null, $members), 'is_string'));
            arsort($votes);
            $a = array_key_first($votes);
            $devArea[$d] = $a;
            $devices[] = ['id' => $d, 'name' => self::name($d, $members), 'name_by_user' => null, 'area_id' => $a, 'manufacturer' => 'IniqDash Sim', 'model' => 'Simulated',
                'entry_type' => null, 'disabled_by' => null, 'via_device_id' => null];
        }
        $entities = [];
        foreach ($world as $id => $e) {
            $d = self::deviceOf($id);
            $orig = self::original($id);
            $own = $e['_area'] ?? null;
            $entities[] = ['entity_id' => $id, 'id' => substr(hash('sha256', 'sim-entity|' . $orig), 0, 32), 'unique_id' => 'sim_' . $orig, 'platform' => 'iniqdash_sim',
                'device_id' => $d, 'area_id' => $d !== null && $own === ($devArea[$d] ?? null) ? null : $own, 'name' => null,
                'original_name' => $e['attributes']['friendly_name'] ?? null, 'entity_category' => str_starts_with($id, 'update.') || preg_match('/^sensor\.demo_[a-z_]+_(door|motion|window|leak)_battery$/', $id) ? 'diagnostic' : null,
                'hidden_by' => null, 'disabled_by' => null];
        }
        return [$entities, $devices, $areas];
    }
}
