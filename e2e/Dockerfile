# Demo Laravel application for the end-to-end suite: the lpb package from
# the sibling repository, SQLite, demo content and the built frontend bundles.
FROM php:8.3-cli

RUN apt-get update && apt-get install -y git unzip sqlite3 libsqlite3-dev \
    && docker-php-ext-install pdo pdo_sqlite \
    && apt-get clean && rm -rf /var/lib/apt/lists/*
COPY --from=composer:latest /usr/bin/composer /usr/bin/composer
ENV COMPOSER_ALLOW_SUPERUSER=1

WORKDIR /srv
RUN composer create-project laravel/laravel app --prefer-dist --no-interaction
WORKDIR /srv/app

COPY lpb /srv/lpb
RUN composer config repositories.lpb '{"type": "path", "url": "/srv/lpb", "options": {"symlink": false}}' \
    && composer require andmarruda/lpb:@dev --no-interaction \
    && php artisan vendor:publish --tag=lpb-config --force \
    && php artisan vendor:publish --tag=lpb-migrations-sql --force

COPY laravel/ /srv/app/
RUN php -r '$f = "bootstrap/providers.php"; $s = file_get_contents($f); file_put_contents($f, str_replace("];", "    App\\Providers\\LpbDemoServiceProvider::class,\n];", $s));' \
    && sed -i 's/^DB_CONNECTION=.*/DB_CONNECTION=sqlite/; s/^APP_URL=.*/APP_URL=http:\/\/localhost:8099/; s/^APP_DEBUG=.*/APP_DEBUG=false/; s/^SESSION_DRIVER=.*/SESSION_DRIVER=file/; s/^CACHE_STORE=.*/CACHE_STORE=file/' .env \
    && echo "LPB_DATABASE_DRIVER=sql" >> .env && echo "LPB_RAW_HTML_WIDGET=true" >> .env && echo "LPB_MEDIA_DISK=database" >> .env && echo "LPB_SQL_CONNECTION=sqlite" >> .env && echo "LPB_LIVE_STREAM_SECONDS=3" >> .env \
    && touch database/database.sqlite \
    && php artisan migrate --force \
    && php artisan db:seed --class=LpbDemoSeeder --force

# Live streams hold a worker each, for LPB_LIVE_STREAM_SECONDS
ENV PHP_CLI_SERVER_WORKERS=8
EXPOSE 8000
CMD ["php", "artisan", "serve", "--host=0.0.0.0", "--port=8000"]
