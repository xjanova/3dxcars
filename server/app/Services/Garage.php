<?php

namespace App\Services;

use App\Http\Requests\CarRequest;
use App\Models\Car;
use App\Models\CarRevision;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Every change to a car goes through here: rules, history, and the copy of the lot that visitors fall back on. */
class Garage
{
    private const STATUS = ['draft' => 'ร่าง', 'available' => 'พร้อมขาย', 'reserved' => 'จองแล้ว', 'sold' => 'ขายแล้ว'];

    public function __construct(private LotFeed $feed) {}

    public function create(array $in): Car
    {
        $this->needSpace();

        return $this->change(function () use ($in) {
            $car = new Car(['slug' => $this->slug($in)]);
            $this->apply($car, $in);
            $this->log($car->refresh(), 'create', 'เพิ่มรถ '.$car->label());

            return $car;
        });
    }

    public function update(Car $car, array $in): Car
    {
        return $this->change(function () use ($car, $in) {
            $car = Car::whereKey($car->id)->lockForUpdate()->firstOrFail();
            if (isset($in['version']) && (int) $in['version'] !== $car->version) {
                throw new HttpResponseException(response()->json(['message' => 'มีคนแก้รถคันนี้ไปแล้วจากอีกเครื่อง เปิดข้อมูลล่าสุดก่อนแล้วแก้ใหม่', 'code' => 'stale'], 409));
            }
            $before = $this->snapshot($car);
            $this->apply($car, $in);
            $summary = implode(' · ', array_filter([empty($in['faces_checked']) ? '' : 'ตรวจป้ายทะเบียนและใบหน้าในรูปแล้ว', $this->describe($before, $this->snapshot($car->refresh()))]));
            if ($summary !== '') {
                $this->log($car, 'update', $summary, $before);
            }

            return $car;
        });
    }

    public function remove(Car $car): void
    {
        $this->change(function () use ($car) {
            $this->log($car, 'delete', 'ย้าย '.$car->label().' ไปถังขยะ', $this->snapshot($car));
            $car->forceFill(['slot' => null, 'status' => 'draft', 'version' => $car->version + 1])->save();
            $car->delete();
        });
    }

    /** Comes back as a draft: a person decides again whether visitors should see it. */
    public function restore(Car $car): Car
    {
        $this->needSpace();

        return $this->change(function () use ($car) {
            $car->restore();
            $car->increment('version');
            $this->log($car, 'restore', 'นำ '.$car->label().' กลับจากถังขยะ เป็นร่าง');

            return $car;
        });
    }

    public function goBack(CarRevision $revision): Car
    {
        $before = $revision->before ?? throw ValidationException::withMessages(['revision' => 'รายการนี้ไม่มีข้อมูลเดิมให้ย้อน']);
        unset($before['faces_checked']); // pictures may have come since, and nobody has looked at those
        $car = Car::findOrFail($revision->car_id);
        $slot = $before['slot'] ?? null;
        if ($slot && Car::where('slot', $slot)->whereKeyNot($car->id)->exists()) {
            $before['slot'] = null; // somebody else stands there now
        }

        return $this->update($car, $before);
    }

    /**
     * One change to a car's pictures. The car's row is locked first, so two phones working on the same car take turns
     * and a blurred picture cannot be undone by a slower request.
     *
     * @param  callable(Car): string  $work  does it and says what was done
     */
    public function pictures(int $id, string $action, callable $work): Car
    {
        return $this->change(function () use ($id, $action, $work) {
            $car = Car::whereKey($id)->lockForUpdate()->firstOrFail();
            $summary = $work($car);
            $this->recheck($car);
            // a platform needs something to show
            $bare = $car->slot && ! $car->shape && ! $car->spins()->where('kind', 'closed')->exists() && ! $car->scans()->exists();
            $car->forceFill(['version' => $car->version + 1] + ($bare ? ['slot' => null] : []))->save();
            $this->log($car, $action, $summary);

            return $car;
        });
    }

    /** What a person has looked at, carried on to everything made from those pictures. */
    private function recheck(Car $car): void
    {
        $photos = $car->photos()->get(['id', 'path', 'checked']);
        $ok = $photos->where('checked', true);
        $names = $ok->map(fn ($p) => basename($p->path))->all();
        foreach ($car->scans()->get() as $scan) {
            $scan->update(['checked' => ! array_diff(array_column($scan->views, 'photo'), $ok->pluck('id')->all())]);
        }
        foreach ($car->spins()->where('source', 'photos')->get() as $spin) {
            $spin->update(['checked' => ! array_diff($spin->files, $names)]);
        }
        $car->faces_checked = $photos->count() === $ok->count();
    }

    private function needSpace(): void
    {
        if (Car::onlyTrashed()->count() >= 2 * config('lot.max_cars')) {
            app(Broom::class)->sweep();
        }
        if (Car::count() >= config('lot.max_cars') || Car::onlyTrashed()->count() >= 2 * config('lot.max_cars')) {
            throw ValidationException::withMessages(['brand' => 'เก็บรถได้ไม่เกิน '.config('lot.max_cars').' คัน ลบรถเก่าก่อน']);
        }
    }

    public function snapshot(Car $car): array
    {
        return Arr::only($car->attributesToArray(), [...Car::FACTS, 'interactive']) + [
            'checks' => $car->checks()->get(['title', 'detail', 'level'])->toArray(),
            'spots' => $car->spots()->get(['key', 'title', 'short', 'say', 'facts', 'warn'])->toArray(),
        ];
    }

    private function apply(Car $car, array $in): void
    {
        $car->fill(Arr::only($in, Car::FACTS));
        if ($car->exists && $car->isDirty('plate') && $car->getOriginal('plate') === 'show') {
            // looked at while the plate was allowed to show: visitors wait until somebody has covered it
            $car->photos()->reorder()->whereNull('hidden')->update(['checked' => false]);
            $this->recheck($car);
        }
        if ($car->exists && ! empty($in['faces_checked'])) {
            $car->photos()->reorder()->whereIn('path', $in['seen'] ?? [])->update(['checked' => true]);
            $this->recheck($car);
        }
        foreach (['specs', 'tags', 'colors'] as $list) {
            $car->$list = array_values(array_unique(array_filter($car->$list ?? [], fn ($v) => $v !== null && $v !== '')));
        }
        // points on the 3D model belong to that model, so a different shape cannot open
        $opens = array_key_exists('interactive', $in) ? $in['interactive'] : $car->interactive && $car->getOriginal('shape') === $car->shape;
        $car->interactive = $opens && in_array($car->shape, config('lot.interactive_shapes'), true);
        if ($car->isPublic()) {
            $this->ready($car);
            $car->published_at ??= now();
        } else {
            $car->slot = null;
        }
        if ($car->slot && $car->isDirty('slot')) {
            $this->clearSlot($car, ! empty($in['take_slot']));
        }
        $car->version = $car->exists ? $car->version + 1 : 1;
        try {
            $car->save();
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['slot' => 'แท่นนี้เพิ่งมีรถคันอื่นขึ้นไป เลือกแท่นอื่น']);
        }

        if (isset($in['checks'])) {
            $car->checks()->delete();
            foreach (array_values($in['checks']) as $i => $c) {
                $car->checks()->create(['title' => $c['title'], 'detail' => $c['detail'] ?? '', 'level' => $c['level'] ?? 'ok', 'sort' => $i]);
            }
        }
        foreach ($in['spots'] ?? [] as $s) {
            $car->spots()->where('key', $s['key'])->first()?->update([
                'title' => $s['title'], 'short' => $s['short'] ?? '', 'say' => $s['say'] ?? '', 'warn' => $s['warn'] ?? false,
                'facts' => array_values(array_filter(array_map(fn ($f) => [$f[0] ?? '', $f[1] ?? ''], $s['facts'] ?? []), fn ($f) => $f[0] !== '' && $f[1] !== '')),
            ]);
        }
    }

    /** What visitors need before a car goes on the site. */
    private function ready(Car $car): void
    {
        $miss = [];
        foreach (['brand', 'model', 'price', ...($car->is_new ? [] : ['year'])] as $k) {
            if (! $car->$k) {
                $miss[$k] = 'ยังไม่ได้กรอก'.CarRequest::LABELS[$k];
            }
        }
        if ($car->was_price && $car->was_price <= $car->price) {
            $miss['was_price'] = 'ราคาก่อนลดต้องสูงกว่าราคาขาย ถ้าไม่มีส่วนลดให้เว้นว่าง';
        }
        // Asked when the car goes in front of people, not on every later edit: pictures nobody has checked are left out of what visitors get anyway.
        $opens = ! in_array($car->getOriginal('status'), Car::PUBLIC, true) || ($car->slot && $car->isDirty('slot'));
        if ($car->exists && $opens && ! $car->faces_checked && ! $car->sample && $car->photos()->exists()) {
            $miss['faces_checked'] = 'ดูรูปให้ครบก่อน ว่าป้ายทะเบียนและใบหน้าเป็นแบบที่ต้องการแล้ว';
        }
        if ($car->slot && $car->isDirty(['slot', 'shape']) && ! $car->shape && ! ($car->exists && ($car->spins()->where('kind', 'closed')->exists() || $car->scans()->exists()))) {
            $miss['slot'] = 'รถที่ขึ้นลานต้องมีรูปรอบคัน หรือเลือกทรง 3 มิติก่อน';
        }
        if ($miss) {
            throw ValidationException::withMessages($miss);
        }
    }

    private function clearSlot(Car $car, bool $take): void
    {
        $there = Car::where('slot', $car->slot)->whereKeyNot($car->id ?? 0)->lockForUpdate()->first();
        if (! $there) {
            return;
        }
        if (! $take) {
            throw ValidationException::withMessages(['slot' => 'แท่นนี้มี '.$there->label().' จอดอยู่']);
        }
        $before = $this->snapshot($there);
        $there->forceFill(['slot' => null, 'version' => $there->version + 1])->save();
        $this->log($there, 'update', 'ลงจากแท่น '.$car->slot.' ให้ '.$car->label(), $before);
    }

    private function describe(array $a, array $b): string
    {
        $out = [];
        foreach (Car::FACTS as $k) {
            if (($a[$k] ?? null) === ($b[$k] ?? null)) {
                continue;
            }
            $say = fn ($v) => match (true) {
                $k === 'status' => self::STATUS[$v] ?? '',
                $k === 'plate' => Car::PLATE[$v] ?? '',
                $k === 'is_new' => $v ? 'รถใหม่' : 'มือสอง',
                in_array($k, ['price', 'was_price', 'km'], true) && $v !== null => number_format((int) $v),
                $v === null || $v === [] || $v === '' => 'ว่าง',
                is_array($v) => implode(', ', $v),
                default => (string) $v,
            };
            $out[] = in_array($k, ['pitch', 'specs', 'tags', 'colors'], true) ? 'แก้'.CarRequest::LABELS[$k] : CarRequest::LABELS[$k].' '.$say($a[$k] ?? null).' → '.$say($b[$k] ?? null);
        }
        foreach (['checks', 'spots'] as $k) {
            if ($a[$k] !== $b[$k]) {
                $out[] = 'แก้'.CarRequest::LABELS[$k];
            }
        }

        return Str::limit(implode(' · ', $out), 290);
    }

    private function log(Car $car, string $action, string $summary, ?array $before = null): void
    {
        $agent = (string) request()->userAgent();
        $device = collect(['iPhone', 'iPad', 'Android', 'Windows', 'Macintosh', 'Linux'])->first(fn ($d) => str_contains($agent, $d), '');
        $car->revisions()->create([
            'action' => $action, 'summary' => $summary, 'before' => $before, 'device' => $device === 'Macintosh' ? 'Mac' : $device,
            // tells two people apart without keeping their address
            'visitor' => substr(hash_hmac('sha256', (string) request()->ip(), (string) config('app.key')), 0, 8),
        ]);
        $last = $car->revisions()->orderByDesc('id')->skip(config('lot.max_revisions_per_car'))->value('id');
        if ($last) {
            $car->revisions()->where('id', '<=', $last)->delete();
        }
    }

    private function change(callable $work): mixed
    {
        $result = DB::transaction($work, 2);
        $this->feed->publish();

        return $result;
    }

    private function slug(array $in): string
    {
        $name = Str::limit(Str::slug(($in['brand'] ?? '').' '.($in['model'] ?? '')), 40, '');

        return ltrim(trim($name, '-').'-', '-').Str::lower(Str::random(6));
    }
}
