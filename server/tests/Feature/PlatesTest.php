<?php

namespace Tests\Feature;

use App\Models\Setting;
use Illuminate\Http\UploadedFile;
use Tests\TestCase;

class PlatesTest extends TestCase
{
    private const BOX = [.4, .6, .2, .1, .41, .6, .6, .62, .59, .7, .4, .68];

    public function test_each_car_has_its_own_choice(): void
    {
        $car = $this->car();
        $this->getJson("/api/admin/cars/$car->id")->assertJsonPath('car.plate', 'blur');
        $r = $this->putJson("/api/admin/cars/$car->id", ['version' => 1, 'plate' => 'logo'])->assertOk()->assertJsonPath('car.plate', 'logo');
        $this->putJson("/api/admin/cars/$car->id", ['version' => $r->json('car.version'), 'plate' => 'x'])->assertUnprocessable();
        $this->assertStringContainsString('ป้ายทะเบียน เบลอ → ปิดด้วยโลโก้', $this->getJson("/api/admin/cars/$car->id/history")->json('history.0.summary'));
        $this->assertArrayNotHasKey('plate', $this->getJson('/api/lot')->json('cars.0'), 'visitors have no use for it');
    }

    public function test_a_covered_picture_remembers_how_and_where(): void
    {
        $car = $this->car();
        $r = $this->post("/api/admin/cars/$car->id/photos", ['section' => 'cabin', 'file' => $this->picture()])->assertCreated();
        [$id, $was] = [$r->json('car.photo_ids.0'), $r->json('car.photos.0.file')];
        $edit = fn (string $was, mixed $hidden) => $this->post("/api/admin/photos/$id", ['was' => $was, 'file' => $this->picture(), 'hidden' => json_encode($hidden)]);
        $r = $edit($was, ['as' => 'blur', 'at' => [self::BOX]])->assertOk()->assertJsonPath('car.photo_hidden.0.as', 'blur');
        $this->assertEquals([self::BOX], $r->json('car.photo_hidden.0.at'));
        $r = $edit($r->json('car.photos.0.file'), ['as' => 'logo', 'logo' => '../../.env', 'at' => [[1, 2], ['a', 0, 0, 0], [0, 0, 1e9, 1], [.1, .1, .2, .2]]])->assertOk();
        $this->assertEquals(['at' => [[.1, .1, .2, .2]], 'as' => 'logo'], $r->json('car.photo_hidden.0'), 'nothing but numbers and our own files');
        $edit($r->json('car.photos.0.file'), 'nonsense')->assertOk()->assertJsonPath('car.photo_hidden.0', null);
        $this->assertStringNotContainsString('hidden', $this->get('/api/lot')->getContent());
    }

    public function test_a_plate_that_was_allowed_to_show_is_not_taken_for_covered(): void
    {
        $car = $this->car();
        $r = $this->post("/api/admin/cars/$car->id/photos", ['section' => 'cabin', 'file' => $this->picture()])->assertCreated();
        $seen = array_column($r->json('car.photos'), 'file');
        $save = fn (array $in) => $this->putJson("/api/admin/cars/$car->id", ['version' => $car->refresh()->version] + $in)->assertOk();
        $save(['plate' => 'show', 'faces_checked' => true, 'seen' => $seen])->assertJsonPath('car.faces_checked', true);
        $save(['price' => 400000])->assertJsonPath('car.faces_checked', true);
        $save(['plate' => 'blur'])->assertJsonPath('car.faces_checked', false);
        $this->assertSame([], $this->getJson('/api/lot')->json('cars.0.photos') ?? []);
        $save(['faces_checked' => true, 'seen' => $seen])->assertJsonPath('car.faces_checked', true);
        $save(['plate' => 'logo'])->assertJsonPath('car.faces_checked', true);
    }

    public function test_the_shop_has_one_logo_and_can_go_back_to_ours(): void
    {
        $this->getJson('/api/admin/cars')->assertJsonPath('logo', null);
        $im = imagecreatetruecolor(300, 100);
        imagesavealpha($im, true);
        imagefill($im, 0, 0, imagecolorallocatealpha($im, 0, 0, 0, 127));
        imagepng($im, $path = tempnam(sys_get_temp_dir(), '3dx'));
        $a = $this->post('/api/admin/logo', ['file' => new UploadedFile($path, 'l.png', 'image/png', null, true)])->assertCreated()->json('logo.file');
        $this->assertMatchesRegularExpression('#^media/shop/[a-z0-9]{16}\.webp$#', $a);
        $file = $this->media.'/'.substr($a, 6);
        $this->assertSame(127, imagecolorsforindex($w = imagecreatefromwebp($file), imagecolorat($w, 5, 5))['alpha'], 'still see-through');
        $b = $this->post('/api/admin/logo', ['file' => $this->picture(2000, 500)])->assertCreated()->assertJsonPath('logo.w', 1024)->json('logo.file');
        $this->assertFileDoesNotExist($file);
        $this->getJson('/api/admin/cars')->assertJsonPath('logo.file', $b);
        $this->post('/api/admin/logo', ['file' => UploadedFile::fake()->createWithContent('x.png', '<?php echo 1;')])->assertUnprocessable();
        $this->deleteJson('/api/admin/logo')->assertOk()->assertJsonPath('logo', null);
        $this->assertSame([0, []], [Setting::count(), glob($this->media.'/shop/*')]);
    }
}
