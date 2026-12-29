<?php

namespace Tests\Feature;

use App\Models\Car;
use App\Models\CarFile;
use App\Models\CarPhoto;
use App\Models\CarScan;
use App\Models\Shape;
use App\Services\Broom;
use Illuminate\Http\UploadedFile;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class ScansTest extends TestCase
{
    /** @return array{0: Car, 1: list<int>} */
    private function shot(int $n = 4, string $role = 'a', array $facts = ['shape' => null]): array
    {
        $car = $this->car($facts);
        for ($i = 0; $i < $n; $i++) {
            $this->post("/api/admin/cars/$car->id/photos", ['section' => 'around', 'role' => $role.($role === 'a' ? $i * 360 / $n : $i), 'file' => $this->picture()])->assertCreated();
        }

        return [$car->refresh(), $car->photos()->pluck('id')->all()];
    }

    private function mesh(?string $head = null): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('car.3dx', $head ?? '3DX1'.gzencode(random_bytes(200)));
    }

    private function scan(Car $car, array $ids, array $more = []): TestResponse
    {
        return $this->post("/api/admin/cars/$car->id/scan", $more + [
            'mesh' => $this->mesh(), 'skin' => $this->picture(1600, 600, 'webp'), 'kind' => 'city', 'size' => [4.1, 1.5, 1.7], 'quality' => 94, 'paint' => '#a01020', 'version' => $car->version,
            'views' => array_map(fn ($id, $i) => ['photo' => $id, 'deg' => $i * 90 + 4, 'fit' => 95], $ids, array_keys($ids)),
        ]);
    }

    public function test_a_scanned_car_stands_on_the_lot_once_its_photos_are_checked(): void
    {
        [$car, $ids] = $this->shot();
        $r = $this->scan($car, $ids)->assertCreated()->assertJsonPath('car.scan.quality', 94)->assertJsonPath('car.scan_views.1.deg', 94);
        $this->assertStringEqualsFile($this->media.'/'.substr($r->json('car.scan.mesh'), 6), file_get_contents($this->media.'/'.substr($r->json('car.scan.mesh'), 6)));
        $this->assertFileExists($this->media.'/'.substr($r->json('car.scan.skin'), 6));
        $this->assertNull($this->getJson('/api/lot')->json('cars.0.scan'), 'nobody has looked at the plates yet');
        $this->assertSame([], $this->getJson('/api/lot')->json('cars.0.photos'));
        $this->putJson("/api/admin/cars/$car->id", ['version' => $r->json('car.version'), 'faces_checked' => true, 'seen' => array_column($r->json('car.photos'), 'file'), 'slot' => 3])->assertOk();
        $this->getJson('/api/lot')->assertJsonPath('cars.0.scan.quality', 94)->assertJsonPath('cars.0.slot', 3)->assertJsonCount(4, 'cars.0.photos');
        // one more picture arrives later: visitors keep what was checked and do not see the new one
        $this->post("/api/admin/cars/$car->id/photos", ['section' => 'marks', 'file' => $this->picture()])->assertCreated()->assertJsonCount(5, 'car.photos');
        $this->getJson('/api/lot')->assertJsonCount(4, 'cars.0.photos')->assertJsonPath('cars.0.scan.quality', 94);
    }

    public function test_blurring_a_photo_takes_the_old_3d_car_off_the_disk(): void
    {
        [$car, $ids] = $this->shot();
        $scan = $this->scan($car, $ids)->json('car.scan');
        $this->post("/api/admin/photos/$ids[0]", ['file' => $this->picture(), 'was' => CarPhoto::find($ids[0])->path])->assertOk()->assertJsonPath('car.scan', null);
        $this->assertFileDoesNotExist($this->media.'/'.substr($scan['skin'], 6));
        $this->assertFileDoesNotExist($this->media.'/'.substr($scan['mesh'], 6));
        $this->assertSame(0, CarScan::withTrashed()->count());
        $this->assertSame(0, CarFile::whereIn('name', [basename($scan['skin']), basename($scan['mesh'])])->count());
    }

    public function test_a_shape_made_from_photos_that_changed_is_refused(): void
    {
        [$car, $ids] = $this->shot();
        $this->post("/api/admin/photos/$ids[2]", ['file' => $this->picture(), 'was' => CarPhoto::find($ids[2])->path])->assertOk();
        $this->scan($car, $ids)->assertConflict()->assertJsonPath('code', 'stale');
        $other = $this->shot();
        $this->scan($car->refresh(), $other[1])->assertConflict();
        $this->assertSame(0, CarScan::count());
    }

    public function test_a_guessed_side_stays_with_the_scan_and_never_becomes_a_fact_about_the_photo(): void
    {
        [$car, $ids] = $this->shot(4, 'f');
        $r = $this->scan($car, $ids)->assertCreated();
        $this->assertSame(['f0', 'f1', 'f2', 'f3'], $car->photos()->pluck('role')->all());
        $this->assertSame([4, 94, 184, 274], array_column($r->json('car.scan_views'), 'deg'));
        $this->assertNull($car->spin());
    }

    public function test_loose_photos_can_be_put_in_walking_order_but_measured_ones_cannot(): void
    {
        [$car, $ids] = $this->shot(4, 'f');
        $new = [$ids[2], $ids[0], $ids[3], $ids[1]];
        $this->postJson("/api/admin/cars/$car->id/order", ['ids' => $new])->assertOk();
        $this->assertSame(['f1', 'f3', 'f0', 'f2'], $car->photos()->orderBy('id')->pluck('role')->all());
        foreach ([array_slice($new, 1), [$ids[0], $ids[0], $ids[1], $ids[2]], [...array_slice($new, 1), 999999], []] as $bad) {
            $this->postJson("/api/admin/cars/$car->id/order", ['ids' => $bad])->assertUnprocessable();
        }
        [$other, $measured] = $this->shot();
        $this->postJson("/api/admin/cars/$other->id/order", ['ids' => array_reverse($measured)])->assertUnprocessable();
        $this->assertSame(['a0', 'a90', 'a180', 'a270'], $other->photos()->orderBy('id')->pluck('role')->all());
        $r = $this->scan($car->refresh(), $new, ['views' => array_map(fn ($id, $i) => ['photo' => $id, 'deg' => $i * 90, 'fit' => 90] + ($i === 1 ? ['odd' => '1'] : []) + ($i === 2 ? ['flaw' => 'soft'] : []) + ($i === 3 ? ['flaw' => 'busy'] : []), $new, array_keys($new))])->assertCreated();
        $this->assertSame([false, true, false, false], array_map(fn ($v) => $v['odd'] ?? false, $r->json('car.scan_views')));
        $this->assertSame([null, null, 'soft', 'busy'], array_map(fn ($v) => $v['flaw'] ?? null, $r->json('car.scan_views')));
    }

    public function test_somebody_can_say_which_side_a_loose_photo_shows(): void
    {
        [$car, $ids] = $this->shot(4, 'f');
        $url = "/api/admin/cars/$car->id/order";
        $this->postJson($url, ['ids' => $ids, 'sides' => [0, 45, 90, 180]])->assertOk();
        $this->assertSame(['f0-0', 'f1-45', 'f2-90', 'f3-180'], $car->photos()->orderBy('id')->pluck('role')->all());
        foreach ([[0, 45, 90], [0, 45, 90, 360], [0, 45, 90, 'x'], [0, 45, 90, null]] as $bad) {
            $this->postJson($url, ['ids' => $ids, 'sides' => $bad])->assertUnprocessable();
        }
        $this->postJson($url, ['ids' => $ids])->assertOk();
        $this->assertSame(['f0', 'f1', 'f2', 'f3'], $car->photos()->orderBy('id')->pluck('role')->all(), 'a new order forgets what was said');
    }

    public function test_visitors_are_told_which_sides_have_no_photo_of_their_own(): void
    {
        [$car, $ids] = $this->shot(4, 'f');
        $this->scan($car, $ids, ['borrowed' => ['270', '315']])->assertCreated()->assertJsonPath('car.scan.borrowed', [270, 315]);
        $this->scan($car->refresh(), $ids)->assertCreated()->assertJsonPath('car.scan.borrowed', []);
        $this->scan($car->refresh(), $ids, ['borrowed' => ['400']])->assertUnprocessable();
    }

    public function test_only_our_own_shape_files_get_in(): void
    {
        [$car, $ids] = $this->shot();
        foreach (['<?php echo 1;', '3DX1<script>', "3DXS\x1f\x8b", '3DX1'.substr(gzencode(random_bytes(400)), 0, 200), '3DX1'.gzencode(str_repeat("\0", 25 * 1048576))] as $bad) {
            $this->scan($car, $ids, ['mesh' => $this->mesh($bad)])->assertUnprocessable();
        }
        $this->scan($car, $ids, ['skin' => UploadedFile::fake()->createWithContent('x.webp', 'no')])->assertUnprocessable();
        $this->scan($car, $ids, ['size' => [4000, 1, 1]])->assertUnprocessable();
        $this->assertSame(0, CarScan::count());
    }

    public function test_the_library_keeps_exact_shapes_with_their_credit(): void
    {
        $in = ['brand' => 'HONDA', 'model' => 'Civic', 'licence' => 'cc-by', 'title' => 'Civic FE', 'author' => 'somebody', 'url' => 'https://sketchfab.com/3d-models/abc', 'size' => [4.67, 1.41, 1.8]];
        $file = fn () => UploadedFile::fake()->createWithContent('s.3dx', '3DXS'.gzencode(random_bytes(90)));
        $this->post('/api/admin/shapes', ['author' => ''] + $in + ['file' => $file()])->assertUnprocessable()->assertJsonValidationErrors('author');
        $this->post('/api/admin/shapes', ['url' => 'javascript:alert(1)'] + $in + ['file' => $file()])->assertUnprocessable();
        $this->post('/api/admin/shapes', ['licence' => 'cc-by-nc'] + $in + ['file' => $file()])->assertUnprocessable();
        $s = $this->post('/api/admin/shapes', $in + ['file' => $file()])->assertCreated()->json('shape');
        $this->assertFileExists($this->media.'/'.substr($s['file'], 6));
        [$car, $ids] = $this->shot();
        $this->scan($car, $ids, ['shape_id' => $s['id']])->assertCreated()->assertJsonPath('car.scan_shape', $s['id'])->assertJsonPath('car.scan.credit.author', 'somebody');
        // out of the library, but the car still says who made the shape
        $this->deleteJson("/api/admin/shapes/$s[id]")->assertOk()->assertJsonCount(0, 'shapes');
        $this->getJson("/api/admin/cars/$car->id")->assertJsonPath('car.scan.credit.author', 'somebody');
        $this->assertSame(1, Shape::withTrashed()->count());
        $this->postJson("/api/admin/shapes/$s[id]/restore")->assertOk()->assertJsonCount(1, 'shapes');
        $this->deleteJson("/api/admin/shapes/$s[id]")->assertOk();
        $this->travel(31)->days();
        app(Broom::class)->sweep();
        $this->assertFileDoesNotExist($this->media.'/'.substr($s['file'], 6));
        $this->getJson("/api/admin/cars/$car->id")->assertJsonPath('car.scan.credit.author', 'somebody');
        $this->postJson("/api/admin/shapes/$s[id]/restore")->assertNotFound();
    }
}
