<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Model::shouldBeStrict(! $this->app->isProduction());

        RateLimiter::for('lot', fn (Request $r) => Limit::perMinute(120)->by($r->ip()));
        // One walkaround is about 50 pictures, so uploads need room; the second limit is for everybody together.
        RateLimiter::for('admin', fn (Request $r) => [
            Limit::perMinute(240)->by('one:'.$r->ip()),
            ...($r->isMethodSafe() ? [] : [Limit::perMinute(900)->by('all')]),
        ]);
    }
}
