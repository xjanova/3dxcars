<?php

$mysql = [
    'host' => env('DB_HOST', '127.0.0.1'),
    'port' => env('DB_PORT', '3306'),
    'database' => env('DB_DATABASE', 'threedx'),
    'username' => env('DB_USERNAME', 'root'),
    'password' => env('DB_PASSWORD', ''),
    'unix_socket' => env('DB_SOCKET', ''),
    'charset' => 'utf8mb4',
    'collation' => 'utf8mb4_unicode_ci',
    'prefix' => '',
    'prefix_indexes' => true,
    'strict' => true,
    'engine' => 'InnoDB',
];

return [
    // "mysql" on the owner's PC (8.4), "mariadb" on the web server (10.6). Both are tested against the same migrations.
    'default' => env('DB_CONNECTION', 'mysql'),
    'connections' => [
        'mysql' => ['driver' => 'mysql'] + $mysql,
        'mariadb' => ['driver' => 'mariadb'] + $mysql,
    ],
    'migrations' => ['table' => 'migrations', 'update_date_on_publish' => false],
];
