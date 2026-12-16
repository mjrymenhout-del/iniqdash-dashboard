# Running IniqDash with Docker

The repository includes a `Dockerfile` (PHP 8.3 with Apache) and a `compose.yaml`. You build the image yourself from the code you
downloaded; there is no ready-made image to pull yet.

## Start

In the IniqDash folder:

```bash
docker compose up -d
```

Open `http://<this machine>:8080` and create your account. The setup wizard then connects Home Assistant, or opens the demo.

## Where your data is

Your account, the Home Assistant token, your dashboards and uploaded pictures are kept in the `iniqdash-data` volume (mounted at
`/data`), never inside the image. Rebuilding or updating the container keeps them. Back up that volume.

## Settings

Set these under `environment:` in `compose.yaml`:

| Variable | What it does |
|---|---|
| `INIQDASH_REQUIRE_HTTPS` | `"off"` allows plain `http://`. This is the default in `compose.yaml`, for use on your own home network. Remove it when IniqDash is reached over HTTPS. |
| `INIQDASH_TRUSTED_PROXIES` | The address of your reverse proxy (or a range such as `172.16.0.0/12`), when HTTPS ends at a proxy in front of IniqDash. |
| `INIQDASH_MIN_PASSWORD_LENGTH` | The shortest password allowed. 12 when not set, never fewer than 8. |
| `TZ` | Your time zone, for example `Europe/London`. |

## Update

Download the new version into the same folder, then:

```bash
docker compose up -d --build
```

## Check

```bash
docker exec iniqdash php /var/www/html/server/check.php
```

It prints `READY` once your account exists.
