<?php

namespace Tests\Feature;

use App\Models\Car;
use App\Models\CarFile;
use App\Models\CarPhoto;
use App\Models\CarSpin;
use App\Services\Broom;
use App\Services\Pictures;
use Illuminate\Http\UploadedFile;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class PhotosTest extends TestCase
{
    private function add(Car $car, string $section, ?string $role = null, ?UploadedFile $file = null): TestResponse
    {
        return $this->post("/api/admin/cars/$car->id/photos", array_filter(['section' => $section, 'role' => $role, 'file' => $file ?? $this->picture()]));
    }

    public function test_a_phone_photo_is_kept_as_clean_webp(): void
    {
        $car = $this->car();
        $jpg = $this->picture(3000, 2000);
        // the note a phone adds: held sideways, and where it was
        $exif = "Exif\0\0II*\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0\x06\0\0\0\0\0\0\0".'GPS-SECRET';
        file_put_contents($jpg->getRealPath(), "\xFF\xD8\xFF\xE1".pack('n', strlen($exif) + 2).$exif.substr(file_get_contents($jpg->getRealPath()), 2));
        $r = $this->add($car, 'cabin', 'dash', new UploadedFile($jpg->getRealPath(), 'a.jpg', 'image/jpeg', null, true))->assertCreated();
        $p = $r->json('car.photos.0');
        $this->assertSame([1365, 2048], [$p['w'], $p['h']], 'turned upright and brought down');
        $bytes = file_get_contents($this->media.'/'.substr($p['file'], 6));
        $this->assertSame('WEBP', substr($bytes, 8, 4));
        $this->assertStringNotContainsString('GPS-SECRET', $bytes);
    }

    public function test_only_pictures_get_in(): void
    {
        $car = $this->car();
        foreach (['<?php echo 1;', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>', "\xFF\xD8\xFF\xE0broken", ''] as $bad) {
            $this->add($car, 'cabin', null, UploadedFile::fake()->createWithContent('x.jpg', $bad))->assertUnprocessable();
        }
        $this->add($car, 'somewhere')->assertUnprocessable();
        $this->add($car, 'cabin', '../../x')->assertUnprocessable();
        $this->assertSame(0, CarFile::count());
    }

    public function test_eight_photos_become_a_car_that_turns(): void
    {
        $car = $this->car(['shape' => null]);
        for ($i = 0; $i < 7; $i++) {
            $r = $this->add($car, 'around', 'a'.($i * 45));
        }
        $this->assertSame(4, $r->json('car.spin.closed.n'), 'four sides are enough to start');
        $r = $this->add($car, 'around', 'a315')->assertCreated();
        $spin = $r->json('car.spin.closed');
        $this->assertSame([8, 800, 600, 4, 2], [$spin['n'], $spin['w'], $spin['h'], $spin['cols'], $spin['rows']]);
        $this->assertSame([1920, 720], array_slice(getimagesize($this->media.'/'.substr($spin['base'].$spin['atlas'], 6)), 0, 2));
        $this->assertCount(8, array_filter($spin['files'], fn ($f) => is_file($this->media.'/'.substr($spin['base'].$f, 6))));
        // a new picture has to be looked at before the car can be saved for visitors
        $v = $r->json('car.version');
        $this->putJson("/api/admin/cars/$car->id", ['version' => $v, 'slot' => 8])->assertUnprocessable()->assertJsonValidationErrors('faces_checked');
        $this->putJson("/api/admin/cars/$car->id", ['version' => $v, 'slot' => 8, 'faces_checked' => true])->assertUnprocessable();
        $this->putJson("/api/admin/cars/$car->id", ['version' => $v, 'slot' => 8, 'faces_checked' => true, 'seen' => array_column($r->json('car.photos'), 'file')])->assertOk()->assertJsonPath('car.slot', 8);
        // without its front there is nothing to turn, and nothing to stand on the platform
        $front = CarPhoto::where('role', 'a0')->first();
        $this->deleteJson("/api/admin/photos/$front->id")->assertOk()->assertJsonPath('car.spin.closed', null)->assertJsonPath('car.slot', null);
        $this->postJson("/api/admin/photos/$front->id/restore")->assertOk()->assertJsonPath('car.spin.closed.n', 8);
    }

    public function test_taking_a_shot_again_replaces_it(): void
    {
        $car = $this->car();
        $this->add($car, 'cabin', 'dash');
        $id = CarPhoto::first()->id;
        $this->post("/api/admin/photos/$id", ['title' => 'หน้าปัด', 'cover' => '1'])->assertOk();
        $r = $this->add($car, 'cabin', 'dash')->assertJsonCount(1, 'car.photos');
        $this->assertSame(['หน้าปัด', true], [$r->json('car.photos.0.title'), $r->json('car.photos.0.cover')]);
    }

    public function test_a_blurred_picture_leaves_no_copy_of_the_plate_on_the_web(): void
    {
        $car = $this->car();
        foreach (['a0', 'a90', 'a180', 'a270'] as $role) {
            $r = $this->add($car, 'around', $role);
        }
        $name = $r->json('car.spin.closed.files.0');
        $old = array_map(fn ($f) => $this->media.'/cars/'.$car->id.'/'.$f, [$name, $r->json('car.spin.closed.atlas')]);
        $this->assertFileExists($old[0]);
        $photo = CarPhoto::where('role', 'a0')->first();
        $r = $this->post("/api/admin/photos/$photo->id", ['file' => $this->picture(rgb: [1, 2, 3]), 'was' => $photo->path])->assertOk();
        $this->assertFileDoesNotExist($old[0]);
        $this->assertFileDoesNotExist($old[1]);
        $this->assertSame(basename($photo->refresh()->path), $r->json('car.spin.closed.files.0'));
        // the server alone keeps the picture from before for a month, in case the edit was a mistake
        $this->assertFileExists("$this->media/keep/$car->id/$name");
        $this->travel(31)->days();
        app(Broom::class)->sweep();
        $this->assertFileDoesNotExist("$this->media/keep/$car->id/$name");
        $this->assertFileExists($this->media.'/'.substr($photo->path, 6));
    }

    public function test_an_edit_made_from_an_older_picture_cannot_undo_a_blur(): void
    {
        $car = $this->car();
        $this->add($car, 'cabin', 'dash');
        $p = CarPhoto::first();
        $was = $p->path;
        $this->post("/api/admin/photos/$p->id", ['file' => $this->picture()])->assertUnprocessable()->assertJsonValidationErrors('was');
        $this->post("/api/admin/photos/$p->id", ['file' => $this->picture(900, 300), 'was' => $was])->assertUnprocessable();
        $this->post("/api/admin/photos/$p->id", ['file' => $this->picture(), 'was' => $was])->assertOk();
        $blurred = $p->refresh()->path;
        $this->post("/api/admin/photos/$p->id", ['file' => $this->picture(), 'was' => $was])->assertConflict()->assertJsonPath('code', 'stale');
        $this->assertSame($blurred, $p->refresh()->path);
        $this->assertCount(1, glob("$this->media/cars/$car->id/*"), 'a refused picture does not stay on the disk');
    }

    public function test_only_the_pictures_a_person_looked_at_are_shown(): void
    {
        $car = $this->car();
        $seen = $this->add($car, 'cabin', 'dash')->json('car.photos.0.file');
        $r = $this->add($car, 'bay', 'engine'); // arrives from another phone during the check
        $save = fn (array $files) => $this->putJson("/api/admin/cars/$car->id", ['version' => $car->refresh()->version, 'faces_checked' => true, 'seen' => $files])->assertOk();
        $save([$seen])->assertJsonPath('car.faces_checked', false);
        $this->getJson('/api/lot')->assertJsonCount(1, 'cars.0.photos')->assertJsonPath('cars.0.photos.0.file', $seen);
        // the car is on the site already: its price can still change while a picture waits
        $this->putJson("/api/admin/cars/$car->id", ['version' => $car->refresh()->version, 'price' => 455000])->assertOk();
        $save([])->assertJsonPath('car.faces_checked', false);
        $this->deleteJson('/api/admin/photos/'.CarPhoto::where('section', 'bay')->first()->id)->assertOk()->assertJsonPath('car.faces_checked', true);
        // going back to an earlier version says nothing about pictures
        $this->add($car, 'bay', 'engine');
        $id = $car->revisions()->where('action', 'update')->whereNotNull('before')->latest('id')->first()->id;
        $this->postJson("/api/admin/revisions/$id/restore")->assertOk()->assertJsonPath('car.faces_checked', false);
        $this->getJson('/api/lot')->assertJsonCount(1, 'cars.0.photos');
    }

    public function test_a_flaw_is_pinned_on_the_car(): void
    {
        $car = $this->car();
        $url = "/api/admin/cars/$car->id/photos";
        $pin = ['0.5', '0.71234', '0.9', '0', '0', '1'];
        $r = $this->post($url, ['section' => 'marks', 'title' => 'รอยขูด', 'note' => 'ยาว 5 ซม.', 'pin' => $pin, 'file' => $this->picture()])->assertCreated();
        $this->assertEquals([.5, .712, .9, 0, 0, 1], $r->json('car.photos.0.pin'));
        $this->assertSame('ยาว 5 ซม.', $r->json('car.photos.0.note'));
        foreach ([[1, 2, 3], [1, 2, 3, 0, 0, 'x'], [99, 0, 0, 0, 0, 1]] as $bad) {
            $this->post($url, ['section' => 'marks', 'pin' => $bad, 'file' => $this->picture()])->assertUnprocessable();
        }
        $id = CarPhoto::first()->id;
        $this->post("/api/admin/photos/$id", ['title' => 'รอยบุบ'])->assertOk()->assertJsonPath('car.photos.0.pin.0', .5);
        $this->post("/api/admin/photos/$id", ['pin' => ''])->assertOk()->assertJsonPath('car.photos.0.pin', null);
    }

    public function test_a_close_picture_sits_inside_a_wider_one(): void
    {
        $car = $this->car();
        foreach (['bay', 'bay', 'bay', 'cabin'] as $s) {
            $this->add($car, $s);
        }
        [$wide, $mid, $near, $dash] = $car->photos()->orderBy('id')->get()->all();
        $put = fn (array $places) => $this->postJson("/api/admin/cars/$car->id/places", ['places' => $places]);
        $at = [.5, 0, .25, 0, .5, .25];
        $r = $put([['photo' => $mid->id, 'parent' => $wide->id, 'at' => $at], ['photo' => $near->id, 'parent' => $mid->id, 'at' => $at]])->assertOk();
        $by = fn ($r, $p) => collect($r->json('car.photos'))->firstWhere('file', $p->path);
        $this->assertSame([$wide->path, $at], [$by($r, $mid)['in'], array_map(fn ($v) => $v + 0, $by($r, $mid)['at'])]);
        $this->assertNull($by($r, $wide)['in']);
        foreach ([
            [['photo' => $wide->id, 'parent' => $near->id, 'at' => $at]], // round and round
            [['photo' => $wide->id, 'parent' => $wide->id, 'at' => $at]], [['photo' => $dash->id, 'parent' => $wide->id, 'at' => $at]], [['photo' => 99999, 'parent' => $wide->id, 'at' => $at]],
            [['photo' => $near->id, 'parent' => $wide->id]], [['photo' => $near->id, 'parent' => $wide->id, 'at' => [1, 0, 0, 0, 1, 0]]], [['photo' => $near->id, 'parent' => $wide->id, 'at' => [.5, 0, 0, 0, -.5, 0]]],
        ] as $bad) {
            $put($bad)->assertUnprocessable();
        }
        $this->assertSame([null, $wide->id, $mid->id], [$wide->refresh()->parent_id, $mid->refresh()->parent_id, $near->refresh()->parent_id]);
        // visitors never get a link to a picture that is not theirs to see
        $this->putJson("/api/admin/cars/$car->id", ['version' => $car->refresh()->version, 'faces_checked' => true, 'seen' => [$mid->path, $near->path]])->assertOk();
        $l = $this->getJson('/api/lot');
        $l->assertJsonCount(2, 'cars.0.photos')->assertJsonPath('cars.0.photos.0.in', null)->assertJsonPath('cars.0.photos.0.at', null)->assertJsonPath('cars.0.photos.1.in', $mid->path);
        $put([['photo' => $near->id, 'parent' => null]])->assertOk();
        $this->assertSame([], $near->refresh()->place, 'remembered, so the page does not suggest it again');
    }

    public function test_limits(): void
    {
        $car = $this->car();
        config(['lot.max_photos_per_car' => 1]);
        $this->add($car, 'cabin')->assertCreated();
        $this->add($car, 'cabin')->assertUnprocessable();
        config(['lot.max_photos_per_car' => 60, 'lot.max_media_bytes' => 10]);
        $this->add($car, 'cabin')->assertUnprocessable()->assertJsonPath('errors.file.0', 'พื้นที่เก็บรูปเต็มแล้ว ลบรูปหรือรถเก่าก่อน');
    }

    public function test_the_broom_only_takes_leftovers(): void
    {
        $car = $this->car();
        $this->add($car, 'cabin', 'dash');
        $lost = app(Pictures::class)->store($car, $this->picture())->name;
        $this->assertSame(0, app(Broom::class)->sweep(), 'an upload in progress is left alone');
        $this->travel(2)->days();
        $this->assertSame(1, app(Broom::class)->sweep());
        $this->assertFileDoesNotExist("$this->media/cars/$car->id/$lost");
        $this->assertFileExists($this->media.'/'.substr(CarPhoto::first()->path, 6));
        CarPhoto::first()->delete();
        $this->travel(31)->days();
        $this->assertSame(1, app(Broom::class)->sweep());
        $this->assertSame(0, CarFile::count());
    }

    public function test_leftovers_never_keep_new_pictures_out(): void
    {
        $car = $this->car();
        $lost = app(Pictures::class)->store($car, $this->picture());
        $this->travel(2)->days();
        config(['lot.max_media_bytes' => $lost->bytes - 1]);
        $this->add($car, 'cabin')->assertCreated();
        $this->assertFileDoesNotExist("$this->media/cars/$car->id/$lost->name");
    }

    public function test_a_car_in_the_bin_is_gone_after_a_month_with_its_pictures(): void
    {
        $car = $this->car();
        $this->add($car, 'cabin', 'dash');
        $this->deleteJson("/api/admin/cars/$car->id")->assertOk();
        $this->travel(29)->days();
        app(Broom::class)->sweep();
        $this->assertDirectoryExists("$this->media/cars/$car->id");
        $this->travel(2)->days();
        app(Broom::class)->sweep();
        $this->assertDirectoryDoesNotExist("$this->media/cars/$car->id");
        $this->assertSame([0, 0, 0], [Car::withTrashed()->count(), CarPhoto::withTrashed()->count(), CarFile::count()]);
    }

    public function test_a_car_from_the_360_page_can_be_imported(): void
    {
        $dir = $this->media.'/web/cars/toyota-yaris-ab12';
        mkdir($dir, 0777, true);
        $spin = ['n' => 8, 'w' => 1440, 'h' => 810, 'pre' => 'closed-x1', 'ext' => 'webp', 'cols' => 8, 'rows' => 1, 'atlas' => 'closed-x1-all.webp', 'hot' => []];
        $data = ['brand' => 'TOYOTA', 'model' => 'YARIS', 'year' => 2020, 'price' => 400000, 'specs' => ['มือเดียว'], 'spin' => ['closed' => $spin], 'inside' => [['seat' => 'driver', 'file' => 'in.webp', 'small' => 'in-s.webp', 'yaw' => 3]], 'shots' => ['marks' => [['file' => 'm.webp', 'w' => 100, 'h' => 100, 'title' => 'รอยขูด', 'warn' => true]]]];
        file_put_contents("$dir/car.json", json_encode($data));
        $this->getJson('/api/admin/packs')->assertJsonPath('packs.0.id', 'toyota-yaris-ab12');
        $this->postJson('/api/admin/packs/toyota-yaris-ab12')->assertCreated()->assertJsonPath('car.spin.closed.files.7', 'closed-x1-07.webp')->assertJsonPath('car.inside.0.file', 'cars/toyota-yaris-ab12/in.webp')->assertJsonPath('car.photos.0.title', 'รอยขูด')->assertJsonPath('car.status', 'draft');
        $this->getJson('/api/admin/packs')->assertJsonCount(0, 'packs');
        $this->postJson('/api/admin/packs/toyota-yaris-ab12')->assertUnprocessable();
        $this->postJson('/api/admin/packs/no-such-car')->assertUnprocessable();
        $this->assertSame(1, CarSpin::count());
    }
}
