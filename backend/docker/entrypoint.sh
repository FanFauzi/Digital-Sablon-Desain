#!/usr/bin/env sh
set -eu

PORT="${PORT:-8080}"

# Bind Apache to the platform-assigned PORT (Render / Railway / Fly.io)
sed -ri "s/Listen [0-9]+/Listen ${PORT}/g" /etc/apache2/ports.conf
sed -ri "s/<VirtualHost \*:[0-9]+>/<VirtualHost *:${PORT}>/g" /etc/apache2/sites-available/000-default.conf

# Normalize platform-generated APP_KEY (e.g. Render generateValue) into valid 32-byte Laravel base64 key
if [ -n "${APP_KEY:-}" ] && [ "${APP_KEY#base64:}" = "${APP_KEY}" ] && [ "${#APP_KEY}" -ne 32 ]; then
    export APP_KEY="base64:$(php -r 'echo base64_encode(hash("sha256", getenv("APP_KEY"), true));')"
fi

# Ensure SQLite file exists if sqlite connection is selected
if [ "${DB_CONNECTION:-sqlite}" = "sqlite" ]; then
    DB_PATH="${DB_DATABASE:-/var/www/html/database/database.sqlite}"
    mkdir -p "$(dirname "$DB_PATH")"
    if [ ! -f "$DB_PATH" ]; then
        touch "$DB_PATH"
    fi
    chown www-data:www-data "$DB_PATH"
fi

chown -R www-data:www-data /var/www/html/storage /var/www/html/bootstrap/cache

# Cache Laravel configuration & routes, then run idempotent migrations + catalog seed
php artisan config:cache
php artisan route:cache
php artisan migrate --force
php artisan db:seed --class=ShirtSeeder --force

exec apache2-foreground
