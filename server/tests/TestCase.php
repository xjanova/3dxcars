<?php

namespace Tests;

use App\Models\Car;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;

abstract class TestCase extends BaseTestCase
{
    use RefreshDatabase;

    protected string $media;

    protected function setUp(): void
    {
        parent::setUp();
        $this->assertStringEndsWith('_test', config('database.connections.mysql.database'));
        $this->media = sys_get_temp_dir().'/3dx-'.bin2hex(random_bytes(6));
        config(['lot.media_dir' => $this->media, 'lot.web_root' => $this->media.'/web', 'lot.keep_dir' => $this->media.'/keep']);
        $this->withHeaders(['X-3DX' => '1', 'User-Agent' => 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)']);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->media);
        parent::tearDown();
    }

    protected function facts(array $more = []): array
    {
        return $more + ['brand' => 'TOYOTA', 'model' => 'YARIS', 'year' => 2021, 'price' => 459000, 'km' => 48000, 'shape' => 'city', 'status' => 'available'];
    }

    protected function car(array $more = []): Car
    {
        return Car::findOrFail($this->postJson('/api/admin/cars', $this->facts($more))->assertCreated()->json('car.key'));
    }

    protected function picture(int $w = 800, int $h = 600, string $as = 'jpeg', array $rgb = [120, 80, 200]): UploadedFile
    {
        $im = imagecreatetruecolor($w, $h);
        imagefill($im, 0, 0, imagecolorallocate($im, ...$rgb));
        $path = tempnam(sys_get_temp_dir(), '3dx');
        "image$as"($im, $path);

        return new UploadedFile($path, 'photo.'.$as, 'image/'.$as, null, true);
    }
}
