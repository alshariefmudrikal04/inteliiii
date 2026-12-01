<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // Set here so the project rules hold whatever the skeleton config says.
        config([
            'app.timezone' => 'Asia/Manila',
            'database.connections.mysql.engine' => 'InnoDB',
            'database.connections.mysql.charset' => 'utf8mb4',
            'database.connections.mysql.collation' => 'utf8mb4_unicode_ci',
        ]);
        date_default_timezone_set('Asia/Manila');
    }

    public function boot(): void
    {
        //
    }
}
