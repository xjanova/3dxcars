<?php

namespace Database\Seeders;

use App\Models\Car;
use App\Services\LotFeed;
use App\Services\Packs;
use Illuminate\Database\Seeder;
use Illuminate\Support\Arr;

/** The sample cars. Runs once: a database that has cars is left alone. */
class DatabaseSeeder extends Seeder
{
    public function run(Packs $packs, LotFeed $feed): void
    {
        if (Car::withTrashed()->exists()) {
            $this->command?->info('There are cars already, nothing added.');

            return;
        }
        foreach (json_decode(file_get_contents(database_path('seed/cars.json')), true, 32, JSON_THROW_ON_ERROR) as $c) {
            $car = Car::create(Arr::except($c, ['spots']) + ['status' => 'available', 'sample' => true, 'published_at' => now()]);
            foreach ($c['spots'] ?? [] as $i => $s) {
                $car->spots()->create($s + ['sort' => $i]);
            }
        }
        foreach ($packs->waiting() as $i => $p) {
            $packs->import($p['id'], $i < 3 ? ['status' => 'available', 'slot' => [8, 7, 9][$i], 'published_at' => now()] : []);
        }
        $feed->publish();
    }
}
