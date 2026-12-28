<?php

namespace App\Services;

use App\Models\Car;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Brings a car folder made by showroom/add.html into the database. The pictures stay where they are. */
class Packs
{
    private const FILE = '/^[a-z0-9][a-z0-9-]{0,59}\.(webp|jpg)$/';

    /** @return list<array{id: string, name: string}> */
    public function waiting(): array
    {
        $out = [];
        foreach (glob(config('lot.web_root').'/cars/*/car.json') ?: [] as $file) {
            $id = basename(dirname($file));
            $j = json_decode((string) file_get_contents($file), true);
            if (is_array($j) && ! Car::withTrashed()->where('slug', $id)->exists()) {
                $out[] = ['id' => $id, 'name' => $this->text($j['brand'] ?? '', 40).' '.$this->text($j['model'] ?? '', 60)];
            }
        }

        return $out;
    }

    public function import(string $id, array $extra = []): Car
    {
        $file = config('lot.web_root')."/cars/$id/car.json";
        $j = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
        if (! is_array($j) || empty($j['spin']['closed'])) {
            throw ValidationException::withMessages(['id' => 'ไม่พบชุดภาพนี้ หรือไฟล์ข้อมูลเสีย']);
        }
        if (Car::withTrashed()->where('slug', $id)->exists()) {
            throw ValidationException::withMessages(['id' => 'ชุดภาพนี้อยู่ในฐานข้อมูลแล้ว']);
        }

        return DB::transaction(function () use ($id, $j, $extra) {
            $base = "cars/$id/";
            $car = Car::create($extra + [
                'slug' => $id, 'sample' => ! empty($j['sample']), 'brand' => $this->text($j['brand'] ?? '', 40), 'model' => $this->text($j['model'] ?? '', 60), 'year' => ($j['year'] ?? 0) ?: null,
                'km' => ($j['km'] ?? 0) ?: null, 'kind' => $this->text($j['kind'] ?? '', 40) ?: null, 'is_new' => ! empty($j['isNew']), 'price' => ($j['price'] ?? 0) ?: null, 'was_price' => ($j['was'] ?? 0) ?: null,
                'color' => $this->text($j['color'] ?? '', 40) ?: null, 'pitch' => $this->text($j['pitch'] ?? '', 300) ?: null, 'specs' => array_map(fn ($s) => $this->text($s, 40), array_slice($j['specs'] ?? [], 0, 6)),
                'tags' => [], 'colors' => [], 'faces_checked' => true, // add.html asks for this before it saves
            ]);
            foreach (['closed', 'open'] as $kind) {
                if ($s = $j['spin'][$kind] ?? null) {
                    $files = array_map(fn ($i) => $this->file(sprintf('%s-%02d.%s', $s['pre'], $i, $s['ext'])), range(0, $s['n'] - 1));
                    $car->spins()->create(['kind' => $kind, 'source' => 'pack', 'checked' => true, 'base' => $base, 'atlas' => $this->file($s['atlas']), 'files' => $files, 'hot' => $s['hot'] ?? []] + array_intersect_key($s, array_flip(['n', 'w', 'h', 'cols', 'rows'])));
                }
            }
            foreach ($j['inside'] ?? [] as $p) {
                $car->panos()->create(['seat' => $p['seat'], 'base' => $base, 'file' => $this->file($p['file']), 'small' => $this->file($p['small']), 'yaw' => $p['yaw'] ?? 0, 'hot' => $p['hot'] ?? []]);
            }
            $sort = 0;
            foreach (['bay', 'marks', 'under'] as $section) {
                foreach ($j['shots'][$section] ?? [] as $p) {
                    $car->photos()->create(['section' => $section, 'checked' => true, 'path' => $base.$this->file($p['file']), 'w' => $p['w'], 'h' => $p['h'], 'title' => $this->text($p['title'] ?? '', 60), 'note' => $this->text($p['note'] ?? '', 200), 'warn' => ! empty($p['warn']), 'hot' => $p['hot'] ?? [], 'sort' => $sort++]);
                }
            }

            return $car->refresh();
        });
    }

    private function text(mixed $v, int $max): string
    {
        return mb_substr(trim((string) preg_replace('/[\x00-\x1f\x7f]/u', ' ', is_scalar($v) ? (string) $v : '')), 0, $max);
    }

    private function file(string $name): string
    {
        return preg_match(self::FILE, $name) ? $name : throw ValidationException::withMessages(['id' => 'ชื่อไฟล์ในชุดภาพไม่ถูกต้อง']);
    }
}
