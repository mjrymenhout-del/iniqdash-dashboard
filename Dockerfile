# IniqDash Standalone in a container: PHP 8.3 with Apache (the same .htaccess routing as a shared host).
#   docker compose up -d        → http://<this machine>:8080  (see compose.yaml and docs/docker.md)
# Your account, Home Assistant token, dashboards and uploads live in /data (a volume) — outside the web root, never in the image.
FROM php:8.3-apache

# the PHP zip extension: design packages (.zip) in Widget Studio
RUN apt-get update && apt-get install -y --no-install-recommends libzip-dev \
 && docker-php-ext-install zip \
 && rm -rf /var/lib/apt/lists/*

# mod_rewrite routes every request through gate.php; mod_headers adds the security headers from .htaccess
RUN a2enmod rewrite headers \
 && sed -ri 's!AllowOverride None!AllowOverride All!g' /etc/apache2/apache2.conf \
 && { echo 'ServerTokens Prod'; echo 'ServerSignature Off'; } > /etc/apache2/conf-available/iniqdash.conf && a2enconf iniqdash \
 && mkdir -p /data && chown www-data:www-data /data && chmod 700 /data

COPY --chown=root:root . /var/www/html/
RUN rm -f /var/www/html/server/local.php

ENV INIQDASH_PRIVATE=/data
VOLUME ["/data"]
EXPOSE 80
HEALTHCHECK --interval=60s --timeout=5s --start-period=20s CMD php -r 'exit(@file_get_contents("http://127.0.0.1/login.php") === false ? 1 : 0);' || exit 1
