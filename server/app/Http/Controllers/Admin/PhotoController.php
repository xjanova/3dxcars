<?php

namespace App\Http\Controllers\Admin;

use App\Http\Requests\CarRequest;
use App\Models\Car;
use App\Models\CarPhoto;
use App\Models\CarScan;
use App\Services\Broom;
use App\Services\Garage;
use App\Services\Pictures;
use App\Services\Spins;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PhotoController
{
    private const SECTIONS = ['around' => 'รอบคัน', 'cabin' => 'ภายใน', 'bay' => 'ห้องเครื่อง', 'marks' => 'ตำหนิ', 'under' => 'ใต้ท้อง', 'other' => 'อื่นๆ'];

    /** x y z on the 3D car in metres, then the way the surface faces there */
    private const PIN = ['pin' => ['sometimes', 'nullable', 'array', 'size:6'], 'pin.*' => ['required', 'numeric', 'between:-12,12']];

    public function __construct(private Garage $garage, private Pictures $pictures, private Spins $spins, private CarController $cars) {}

    public function store(Request $request, Car $car, Broom $broom): JsonResponse
    {
        $in = $this->check($request, [
            'file' => ['required', 'file', 'max:15360'],
            'section' => ['required', Rule::in(array_keys(self::SECTIONS))],
            'role' => ['nullable', 'string', 'max:20', 'regex:/^[a-z0-9-]+$/'],
            'title' => ['nullable', 'string', 'max:60'], 'note' => ['nullable', 'string', 'max:200'],
        ] + self::PIN);
        $around = $in['section'] === 'around';
        $full = fn (Car $car, int $more = 1) => $car->photos()->count() + $more > config('lot.max_photos_per_car') && throw ValidationException::withMessages(['file' => 'รถหนึ่งคันใส่รูปได้ '.config('lot.max_photos_per_car').' รูป ลบรูปที่ไม่ใช้ก่อน']);
        $full($car, empty($in['role']) ? 1 : 0); // before anything is written; asked again below, one upload at a time
        $file = $this->pictures->store($car, $request->file('file'), $around ? 1440 : Pictures::MAX_SIDE);
        $car = $this->orDrop([$file], fn () => $this->garage->pictures($car->id, 'photo', function (Car $car) use ($in, $file, $around, $full) {
            $role = $in['role'] ?? null;
            // a guided shot has one picture: taking it again replaces it
            $old = $role ? $car->photos()->where('section', $in['section'])->where('role', $role)->first() : null;
            $old?->delete();
            $full($car);
            $car->photos()->create([
                'section' => $in['section'], 'role' => $role, 'path' => $this->pictures->base($car).$file->name, 'w' => $file->w, 'h' => $file->h,
                'title' => $in['title'] ?? $old?->title ?? '', 'note' => $in['note'] ?? $old?->note ?? '', 'warn' => $in['section'] === 'marks', 'cover' => $old?->cover ?? false,
                'pin' => $this->numbers($in['pin'] ?? null) ?? $old?->pin, 'sort' => $old?->sort ?? (int) $car->photos()->max('sort') + 1,
            ]);
            if ($around) {
                $this->strip($car); // made from the old set
                $this->spins->fromPhotos($car);
            }

            return 'เพิ่มรูป'.self::SECTIONS[$in['section']];
        }));
        if (random_int(1, 40) === 1) {
            $broom->sweep();
        }

        return $this->cars->reply($car, 201);
    }

    public function update(Request $request, CarPhoto $photo): JsonResponse
    {
        $in = $this->check($request, [
            'title' => ['sometimes', 'nullable', 'string', 'max:60'], 'note' => ['sometimes', 'nullable', 'string', 'max:200'], 'warn' => ['sometimes', 'boolean'], 'cover' => ['sometimes', 'boolean'],
            'file' => ['sometimes', 'file', 'max:15360'], 'was' => ['required_with:file', 'string', 'max:160'], 'hidden' => ['sometimes', 'json', 'max:4000'],
        ] + self::PIN);
        $file = $request->hasFile('file') ? $this->pictures->store(Car::findOrFail($photo->car_id), $request->file('file'), $photo->section === 'around' ? 1440 : Pictures::MAX_SIDE) : null;
        $car = $this->orDrop([$file], fn () => $this->garage->pictures($photo->car_id, 'photo', function (Car $car) use ($photo, $in, $file) {
            $photo = $car->photos()->findOrFail($photo->id);
            if ($file) { // the same picture after blurring
                if ($in['was'] !== $photo->path) { // somebody else blurred it first; this one was made from the older picture
                    $this->stale('รูปนี้เพิ่งถูกแก้จากอีกเครื่อง เปิดรูปล่าสุดแล้วแก้ใหม่');
                }
                if (abs($file->w / $file->h / ($photo->w / $photo->h) - 1) > .02) {
                    throw ValidationException::withMessages(['file' => 'รูปที่แก้แล้วต้องมีสัดส่วนเท่ารูปเดิม']);
                }
                $old = $photo->path;
                $photo->fill(['path' => $this->pictures->base($car).$file->name, 'w' => $file->w, 'h' => $file->h, 'checked' => false]);
                if (str_starts_with($old, $this->pictures->base($car))) {
                    $this->pictures->retire($car, basename($old));
                }
            }
            if ($file && isset($in['hidden'])) {
                $photo->hidden = $this->hidden($in['hidden']);
            }
            if (! empty($in['cover'])) {
                $car->photos()->whereKeyNot($photo->id)->update(['cover' => false]);
            }
            foreach (['title', 'note'] as $k) {
                if (array_key_exists($k, $in)) {
                    $photo->$k = $in[$k] ?? '';
                }
            }
            if (array_key_exists('pin', $in)) {
                $photo->pin = $this->numbers($in['pin']);
            }
            $photo->fill(array_intersect_key($in, ['warn' => 1, 'cover' => 1]))->save();
            if ($file && $photo->section === 'around') {
                $this->strip($car); // the 3D car still wears the picture as it was
                $this->spins->fromPhotos($car);
            }

            return 'แก้รูป'.self::SECTIONS[$photo->section];
        }));

        return $this->cars->reply($car);
    }

    public function destroy(CarPhoto $photo): JsonResponse
    {
        return $this->cars->reply($this->garage->pictures($photo->car_id, 'photo', function (Car $car) use ($photo) {
            $photo->delete();
            if ($photo->section === 'around') {
                $this->strip($car);
                $this->spins->fromPhotos($car);
            }

            return 'ลบรูป'.self::SECTIONS[$photo->section];
        }));
    }

    public function restore(int $id): JsonResponse
    {
        $photo = CarPhoto::onlyTrashed()->findOrFail($id);

        return $this->cars->reply($this->garage->pictures($photo->car_id, 'photo', function (Car $car) use ($photo) {
            if ($photo->role) {
                $car->photos()->where('section', $photo->section)->where('role', $photo->role)->delete();
            }
            if ($car->photos()->count() >= config('lot.max_photos_per_car')) {
                throw ValidationException::withMessages(['file' => 'รถหนึ่งคันใส่รูปได้ '.config('lot.max_photos_per_car').' รูป ลบรูปที่ไม่ใช้ก่อน']);
            }
            $photo->restore();
            if ($photo->section === 'around') {
                $this->strip($car);
                $this->spins->fromPhotos($car);
            }

            return 'นำรูป'.self::SECTIONS[$photo->section].'กลับมา';
        }));
    }

    /** Loose pictures around the car, in the order somebody walked, and if they said so the side each one shows. */
    public function order(Request $request, Car $car): JsonResponse
    {
        $in = $this->check($request, ['ids' => ['required', 'array', 'max:60'], 'ids.*' => ['required', 'integer', 'distinct'], 'sides' => ['sometimes', 'array', 'size:'.count((array) $request->input('ids'))], 'sides.*' => ['required', 'integer', 'between:0,359']]);

        return $this->cars->reply($this->garage->pictures($car->id, 'photo', function (Car $car) use ($in) {
            $have = $car->photos()->where('section', 'around')->get()->keyBy('id');
            // a bearing the phone measured is a fact and has no place in a list like this
            if ($have->count() !== count($in['ids']) || $have->contains(fn ($p) => ! preg_match('/^f\d+(-\d+)?$/', (string) $p->role)) || $have->keys()->diff($in['ids'])->isNotEmpty()) {
                throw ValidationException::withMessages(['ids' => 'รูปรอบคันเปลี่ยนไปแล้ว โหลดหน้านี้ใหม่แล้วเรียงอีกครั้ง']);
            }
            $sides = array_values($in['sides'] ?? []);
            foreach (array_values($in['ids']) as $i => $id) {
                $have[$id]->forceFill(['role' => 'f'.$i.(isset($sides[$i]) ? '-'.(int) $sides[$i] : '')])->save();
            }

            return 'เรียงรูปรอบคันใหม่';
        }));
    }

    /** Pictures of the same thing from several distances: which one sits where inside a wider one. Zooming in goes on in the close one. */
    public function places(Request $request, Car $car): JsonResponse
    {
        $in = $this->check($request, [
            'places' => ['required', 'array', 'max:60'], 'places.*.photo' => ['required', 'integer', 'distinct'], 'places.*.parent' => ['nullable', 'integer'],
            'places.*.at' => ['nullable', 'required_with:places.*.parent', 'array', 'size:6'], 'places.*.at.*' => ['required', 'numeric', 'between:-5,5'],
        ]);

        return $this->cars->reply($this->garage->pictures($car->id, 'photo', function (Car $car) use ($in) {
            $have = $car->photos()->where('section', '!=', 'around')->get()->keyBy('id');
            $bad = fn () => throw ValidationException::withMessages(['places' => 'วางรูปใกล้ในรูปกว้างไม่ได้ เลือกรูปใหม่อีกครั้ง']);
            foreach ($in['places'] as $p) {
                $photo = $have[$p['photo']] ?? $bad();
                if (empty($p['parent'])) {
                    $photo->fill(['parent_id' => null, 'place' => []]);

                    continue;
                }
                $at = $this->numbers($p['at'], 5);
                $share = $at[0] * $at[4] - $at[1] * $at[3]; // how much of the wider picture it covers
                if (($have[$p['parent']] ?? null)?->section !== $photo->section || $share < .0003 || $share > .95) {
                    $bad();
                }
                $photo->fill(['parent_id' => (int) $p['parent'], 'place' => $at]);
            }
            foreach ($have as $photo) { // nothing may sit inside itself, not even three pictures on
                for ($up = $photo, $n = 0; $up?->parent_id; $up = $have[$up->parent_id] ?? null) {
                    if (++$n > 12) {
                        $bad();
                    }
                }
                $photo->save();
            }

            return 'จับคู่รูปใกล้กับรูปกว้าง';
        }));
    }

    /** The car in 3D, made on the phone or computer that took the photos. Also tells where each photo was taken from. */
    public function scan(Request $request, Car $car): JsonResponse
    {
        $in = $this->check($request, [
            'mesh' => ['required', 'file', 'max:4096'], 'skin' => ['required', 'file', 'max:15360'],
            'kind' => ['required', 'string', 'max:20', 'regex:/^[a-z0-9]+$/'], 'shape_id' => ['nullable', 'integer', Rule::exists('shapes', 'id')->whereNull('deleted_at')],
            'size' => ['required', 'array', 'size:3'], 'size.*' => ['numeric', 'between:0.5,20'], 'quality' => ['required', 'integer', 'between:0,100'], 'paint' => ['nullable', 'regex:/^#[0-9a-f]{6}$/'],
            'views' => ['required', 'array', 'between:4,36'], 'views.*.photo' => ['required', 'integer', 'distinct'], 'views.*.deg' => ['required', 'integer', 'between:0,359'], 'views.*.odd' => ['sometimes', 'boolean'], 'views.*.fit' => ['required', 'integer', 'between:0,100'],
            'views.*.flaw' => ['sometimes', Rule::in(['soft', 'cut', 'dark', 'busy'])], 'borrowed' => ['sometimes', 'array', 'max:12'], 'borrowed.*' => ['integer', 'between:0,359'],
            'version' => ['required', 'integer'], 'plates' => ['sometimes', 'json', 'max:30000'],
        ]);
        $plates = json_decode($in['plates'] ?? '[]', true); // where the scanner thinks the number plate is, one list for each view
        $stale = 'รูปรอบคันเปลี่ยนไประหว่างสร้าง 3 มิติ กดสร้างใหม่อีกครั้ง';
        if ((int) $in['version'] !== $car->version) { // saves storing files for nothing; asked again below, where nobody can get in between
            $this->stale($stale);
        }
        $mesh = $this->pictures->keep($car, $request->file('mesh'), '3DX1');
        $skin = $this->pictures->store($car, $request->file('skin'), 4096);
        $car = $this->orDrop([$mesh, $skin], fn () => $this->garage->pictures($car->id, 'scan', function (Car $car) use ($in, $mesh, $skin, $stale, $plates) {
            // a photo blurred or retaken while the shape was being made would come back inside it
            if ((int) $in['version'] !== $car->version || $car->photos()->where('section', 'around')->whereIn('id', array_column($in['views'], 'photo'))->count() !== count($in['views'])) {
                $this->stale($stale);
            }
            $this->strip($car);
            $car->scans()->create([
                'shape_id' => $in['shape_id'] ?? null, 'kind' => $in['kind'], 'mesh' => $mesh->name, 'skin' => $skin->name, 'size' => array_map('floatval', $in['size']), 'quality' => $in['quality'], 'paint' => $in['paint'] ?? '',
                'views' => array_map(fn ($v, $i) => ['photo' => (int) $v['photo'], 'deg' => (int) $v['deg'], 'fit' => (int) $v['fit']] + (empty($v['odd']) ? [] : ['odd' => true]) + (empty($v['flaw']) ? [] : ['flaw' => $v['flaw']]) + (($p = $this->boxes($plates[$i] ?? null)) ? ['plate' => $p] : []), array_values($in['views']), array_keys(array_values($in['views']))),
                'borrowed' => array_map('intval', array_values($in['borrowed'] ?? [])),
            ]);
            $this->spins->fromPhotos($car);

            return 'สร้างรถ 3 มิติจากรูป '.count($in['views']).' มุม';
        }));

        return $this->cars->reply($car, 201);
    }

    public function dropScan(CarScan $scan): JsonResponse
    {
        return $this->cars->reply($this->garage->pictures($scan->car_id, 'scan', function (Car $car) {
            $this->strip($car);

            return 'ลบรถ 3 มิติ';
        }));
    }

    /** Takes the 3D car away for good: it wears copies of the photos, so it may show something that has just been hidden. */
    private function strip(Car $car): void
    {
        foreach ($car->scans()->withTrashed()->get() as $scan) {
            $this->pictures->erase($car, $scan->mesh);
            $this->pictures->erase($car, $scan->skin);
            $scan->forceDelete();
        }
    }

    /** Files are written before the car is locked. If the change is refused, they do not stay behind. */
    private function orDrop(array $files, callable $work): Car
    {
        try {
            return $work();
        } catch (\Throwable $e) {
            foreach (array_filter($files) as $f) {
                $this->pictures->erase((new Car)->forceFill(['id' => $f->car_id]), $f->name);
            }
            throw $e;
        }
    }

    /** How the plate was covered in a picture. Anything that is not the shape we know becomes nothing. */
    private function hidden(string $json): ?array
    {
        $h = json_decode($json, true);
        if (! is_array($h) || ! in_array($h['as'] ?? null, ['blur', 'logo'], true)) {
            return null;
        }
        $logo = $h['logo'] ?? null;

        return ['as' => $h['as'], 'at' => $this->boxes($h['at'] ?? null)] + ($h['as'] === 'logo' && is_string($logo) && preg_match('#^media/shop/[a-z0-9]{16}\.webp$#', $logo) ? ['logo' => $logo] : []);
    }

    /** @return list<list<float>> x y width height in parts of the picture, then maybe its four corners */
    private function boxes(mixed $l): array
    {
        $ok = fn ($b) => is_array($b) && in_array(count($b), [4, 12], true) && ! array_filter($b, fn ($v) => ! is_numeric($v) || abs($v) > 3);

        return array_map(fn ($b) => $this->numbers($b, 4), array_slice(array_values(array_filter(is_array($l) ? $l : [], $ok)), 0, 8));
    }

    private function stale(string $message): never
    {
        throw new HttpResponseException(response()->json(['message' => $message, 'code' => 'stale'], 409));
    }

    /** @return list<float>|null */
    private function numbers(?array $l, int $digits = 3): ?array
    {
        return $l ? array_map(fn ($v) => round((float) $v, $digits), array_values($l)) : null;
    }

    private function check(Request $request, array $rules): array
    {
        return $request->validate($rules, CarRequest::plain(), ['mesh' => 'ไฟล์ทรง 3 มิติ', 'skin' => 'ภาพห่อรถ', 'views' => 'รูปรอบคัน', 'title' => 'ชื่อรูป', 'note' => 'รายละเอียดรูป', 'file' => 'รูป', 'places' => 'รูปใกล้', 'was' => 'รูปเดิม', 'pin' => 'ตำแหน่งบนรถ']);
    }
}
