<?php

$root = dirname(__DIR__, 2);

return [
    // No login yet, by the owner's choice (2026-12-28). false shuts the whole back office.
    'admin_open' => (bool) env('ADMIN_OPEN', true),

    // Folder the web server shows as /media. Pictures and lot.json (the last good copy of the lot) live here.
    'media_dir' => env('MEDIA_DIR', $root.'/.dev/media'),
    // Pictures as they were before somebody blurred or replaced them. Never inside the web folder: they may show a number plate.
    'keep_dir' => env('KEEP_DIR', storage_path('app/originals')),
    // Folder with cars/<id>/car.json made by showroom/add.html. On the live site the pages sit in web/, beside this app.
    'web_root' => env('WEB_ROOT', is_dir($root.'/web') ? $root.'/web' : $root.'/showroom/public'),

    // Anyone can reach the back office for now, so the disk and the tables have a ceiling.
    'max_media_bytes' => (int) env('MAX_MEDIA_MB', 3000) * 1048576,
    'max_cars' => (int) env('MAX_CARS', 500),
    'max_photos_per_car' => 60,
    'max_revisions_per_car' => 200,

    'slots' => 9,
    'shapes' => ['s7', 'trek', 'x5', 'city', 'gt', 'van'],
    'interactive_shapes' => ['s7', 'trek'],
    'paints' => ['silver', 'white', 'navy', 'red', 'black', 'sky', 'bronze', 'gold'],

    // https://www.cloudflare.com/ips/ : only these may say who the visitor is
    'proxies' => [
        '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22',
        '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
        '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
    ],
];
