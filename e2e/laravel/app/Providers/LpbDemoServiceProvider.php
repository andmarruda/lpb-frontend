<?php

namespace App\Providers;

use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

class LpbDemoServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        config(['filesystems.disks.demo' => ['driver' => 'local', 'root' => public_path('demo'), 'url' => '/demo', 'visibility' => 'public']]);
    }

    public function boot(): void
    {
        Gate::define('lpb.edit', fn ($user) => $user !== null);
        Gate::define('lpb.publish', fn ($user) => $user?->email === 'editor@example.com');

        $this->loadRoutesFrom(base_path('routes/lpb-demo.php'));
    }
}
