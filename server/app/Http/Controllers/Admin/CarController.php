<?php

namespace App\Http\Controllers\Admin;

use App\Http\Requests\CarRequest;
use App\Models\Car;
use App\Models\CarFile;
use App\Models\CarRevision;
use App\Models\Setting;
use App\Services\Garage;
use App\Services\LotFeed;
use App\Services\Packs;
use Illuminate\Http\JsonResponse;

class CarController
{
    public function __construct(private Garage $garage, private LotFeed $feed) {}

    public function index(): JsonResponse
    {
        return response()->json([
            'cars' => Car::withTrashed()->full()->orderByDesc('updated_at')->orderByDesc('id')->get()->map($this->show(...)),
            'logo' => Setting::read(LogoController::KEY),
            'disk' => ['used' => (int) CarFile::sum('bytes'), 'max' => config('lot.max_media_bytes')],
        ]);
    }

    public function one(int $id): JsonResponse
    {
        return $this->reply(Car::withTrashed()->findOrFail($id));
    }

    public function store(CarRequest $request): JsonResponse
    {
        return $this->reply($this->garage->create($request->validated()), 201);
    }

    public function update(CarRequest $request, Car $car): JsonResponse
    {
        return $this->reply($this->garage->update($car, $request->validated()));
    }

    public function destroy(Car $car): JsonResponse
    {
        $this->garage->remove($car);

        return $this->reply(Car::withTrashed()->findOrFail($car->id));
    }

    public function restore(int $id): JsonResponse
    {
        return $this->reply($this->garage->restore(Car::onlyTrashed()->findOrFail($id)));
    }

    public function history(int $id): JsonResponse
    {
        return response()->json(['history' => CarRevision::where('car_id', $id)->orderByDesc('id')->limit(60)->get()->map(fn ($r) => [
            'id' => $r->id, 'action' => $r->action, 'summary' => $r->summary, 'device' => $r->device, 'visitor' => $r->visitor, 'at' => $r->created_at?->toIso8601ZuluString(), 'back' => $r->before !== null && $r->action !== 'delete',
        ])]);
    }

    public function back(CarRevision $revision): JsonResponse
    {
        return $this->reply($this->garage->goBack($revision));
    }

    /** Cars made with showroom/add.html (360 camera) that are not in the database yet. */
    public function packs(Packs $packs): JsonResponse
    {
        return response()->json(['packs' => $packs->waiting()]);
    }

    public function import(string $id, Packs $packs): JsonResponse
    {
        $car = $packs->import($id);
        $this->garage->pictures($car->id, 'create', fn () => 'นำเข้ารถจากชุดภาพ '.$id);

        return $this->reply($car, 201);
    }

    public function reply(Car $car, int $status = 200): JsonResponse
    {
        return response()->json(['car' => $this->show($car->refresh()->load(Car::PARTS))], $status);
    }

    private function show(Car $c): array
    {
        $c->loadMissing(['spots']);

        return ['key' => $c->id, 'version' => $c->version, 'faces_checked' => $c->faces_checked, 'deleted' => $c->trashed(), 'updated' => $c->updated_at?->toIso8601ZuluString(), 'created' => $c->created_at?->toIso8601ZuluString(),
            'plate' => $c->plate, 'photo_ids' => $c->photos->sortByDesc('cover')->pluck('id')->values(), 'photo_hidden' => $c->photos->sortByDesc('cover')->pluck('hidden')->values(),
            'scan_id' => $c->scans->first()?->id, 'scan_views' => $c->scans->first()?->views, 'scan_shape' => $c->scans->first()?->shape_id] + $this->feed->car($c);
    }
}
