<?php

namespace App\Services;

use App\Models\Car;
use App\Models\CarFile;
use App\Models\Shape;
use GdImage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Takes pictures in. Every upload is decoded and written again as WebP, which drops the place and time the
 * phone stores in a photo and anything that is not a picture.
 */
class Pictures
{
    public const MAX_SIDE = 2048;

    public function store(Car $car, UploadedFile $file, int $maxSide = self::MAX_SIDE): CarFile
    {
        $this->needRoom();

        return $this->write($car, $this->open($file, $maxSide));
    }

    /** The shop's own picture for number plates. See-through parts stay see-through. */
    public function logo(UploadedFile $file): array
    {
        $image = $this->open($file, 1024);
        $dir = config('lot.media_dir').'/shop';
        is_dir($dir) || @mkdir($dir, 0755, true);
        $name = Str::lower(Str::random(16)).'.webp';
        imagepalettetotruecolor($image);
        imagesavealpha($image, true);
        if (! imagewebp($image, "$dir/$name.part", 90) || ! filesize("$dir/$name.part") || ! rename("$dir/$name.part", "$dir/$name")) {
            @unlink("$dir/$name.part");
            throw new \RuntimeException('cannot write logo');
        }

        return ['file' => 'media/shop/'.$name, 'w' => imagesx($image), 'h' => imagesy($image)];
    }

    public function dropLogo(?string $file): void
    {
        if ($file) {
            @unlink(config('lot.media_dir').'/shop/'.basename($file));
        }
    }

    /** Decodes a picture somebody sent, upright and no larger than maxSide. */
    private function open(UploadedFile $file, int $maxSide): GdImage
    {
        ini_set('memory_limit', '256M'); // a 16-megapixel picture needs 64 MB open, twice while it is resized
        $info = @getimagesize($file->getRealPath());
        if (! $info || ! in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) {
            $this->fail('เปิดรูปนี้ไม่ได้ ใช้ไฟล์ JPG, PNG หรือ WebP');
        }
        // checked before decoding: a tiny file can unpack into gigabytes
        if ($info[0] < 64 || $info[1] < 64 || $info[0] * $info[1] > 16_000_000) {
            $this->fail('ขนาดรูปเล็กหรือใหญ่เกินไป');
        }
        $image = @imagecreatefromstring((string) file_get_contents($file->getRealPath()));
        if (! $image) {
            $this->fail('รูปนี้เสียหรืออ่านไม่ได้ ลองถ่ายใหม่');
        }

        return $this->shrink($this->upright($image, $file, $info[2]), $maxSide);
    }

    public function write(Car $car, GdImage $image, int $quality = 82): CarFile
    {
        $dir = $this->dir($car);
        if (! is_dir($dir) && ! @mkdir($dir, 0755, true) && ! is_dir($dir)) {
            throw new \RuntimeException('cannot create '.$dir);
        }
        $name = Str::lower(Str::random(16)).'.webp';
        imagepalettetotruecolor($image);
        // written beside the final name first, so a full disk never leaves half a picture in use
        if (! imagewebp($image, "$dir/$name.part", $quality) || ! filesize("$dir/$name.part") || ! rename("$dir/$name.part", "$dir/$name")) {
            @unlink("$dir/$name.part");
            throw new \RuntimeException('cannot write picture');
        }

        return $car->files()->create(['name' => $name, 'w' => imagesx($image), 'h' => imagesy($image), 'bytes' => filesize("$dir/$name")]);
    }

    /** One sheet with every frame, so the lot can turn the car before the sharp pictures arrive. */
    public function sheet(Car $car, array $names, int $cols, int $cellW, int $cellH): CarFile
    {
        $sheet = imagecreatetruecolor($cols * $cellW, (int) ceil(count($names) / $cols) * $cellH);
        foreach (array_values($names) as $i => $name) {
            $frame = imagecreatefromwebp($this->dir($car).'/'.$name);
            imagecopyresampled($sheet, $frame, ($i % $cols) * $cellW, intdiv($i, $cols) * $cellH, 0, 0, $cellW, $cellH, imagesx($frame), imagesy($frame));
            unset($frame);
        }

        return $this->write($car, $sheet, 80);
    }

    /** A file that is not a picture: a 3D shape packed by our own page. Only the first bytes are known here, so it is never run or shown as a page. */
    public function keep(Car $car, UploadedFile $file, string $magic): CarFile
    {
        $this->needRoom();
        $dir = $this->dir($car);
        is_dir($dir) || @mkdir($dir, 0755, true);
        $name = self::pack($file, $magic, $dir);

        return $car->files()->create(['name' => $name, 'w' => 0, 'h' => 0, 'bytes' => filesize("$dir/$name")]);
    }

    public static function pack(UploadedFile $file, string $magic, string $dir): string
    {
        $head = (string) file_get_contents($file->getRealPath(), false, null, 0, 6);
        if (substr($head, 0, 4) !== $magic || substr($head, 4, 2) !== "\x1f\x8b") {
            throw ValidationException::withMessages(['mesh' => 'ไฟล์ทรง 3 มิติไม่ถูกต้อง ลองสร้างใหม่อีกครั้ง']);
        }
        self::unpacks($file);
        is_dir($dir) || @mkdir($dir, 0755, true);
        $name = Str::lower(Str::random(16)).'.3dx';
        if (! copy($file->getRealPath(), "$dir/$name.part") || ! rename("$dir/$name.part", "$dir/$name")) {
            @unlink("$dir/$name.part");
            throw new \RuntimeException('cannot write shape');
        }

        return $name;
    }

    /** Unpacks it once without keeping anything: a small file can be made to unpack into gigabytes and would stop every visitor's browser. */
    private static function unpacks(UploadedFile $file): void
    {
        $in = fopen($file->getRealPath(), 'rb');
        fseek($in, 4);
        $zip = inflate_init(ZLIB_ENCODING_GZIP);
        $size = 0;
        while (! feof($in) && inflate_get_status($zip) !== ZLIB_STREAM_END) {
            $out = @inflate_add($zip, (string) fread($in, 8192));
            if ($out === false || ($size += strlen($out)) > 24 * 1048576) {
                break;
            }
        }
        fclose($in);
        if (inflate_get_status($zip) !== ZLIB_STREAM_END || $size > 24 * 1048576) {
            throw ValidationException::withMessages(['mesh' => 'ไฟล์ทรง 3 มิติไม่ถูกต้อง ลองสร้างใหม่อีกครั้ง']);
        }
    }

    /** Gone for good, once the change that made it useless is really saved. */
    public function erase(Car $car, string $name): void
    {
        $car->files()->where('name', $name)->delete();
        $path = $this->dir($car).'/'.$name;
        DB::afterCommit(fn () => @unlink($path));
    }

    /**
     * The picture as it was before an edit. It may show what somebody wanted hidden, so it leaves the web folder at once.
     * For a month it stays where only the server can reach it, in case the edit was a mistake.
     */
    public function retire(Car $car, string $name): void
    {
        $car->files()->where('name', $name)->update(['name' => '~'.$name]);
        [$from, $dir] = [$this->dir($car).'/'.$name, config('lot.keep_dir').'/'.$car->id];
        DB::afterCommit(function () use ($from, $dir, $name) {
            is_dir($dir) || @mkdir($dir, 0700, true);
            @rename($from, "$dir/$name") || @unlink($from);
        });
    }

    public function dir(Car $car): string
    {
        return config('lot.media_dir').'/cars/'.$car->id;
    }

    public function base(Car $car): string
    {
        return 'media/cars/'.$car->id.'/';
    }

    public function needRoom(): void
    {
        $full = fn () => (int) CarFile::sum('bytes') + (int) Shape::withTrashed()->sum('bytes') > config('lot.max_media_bytes');
        if ($full()) {
            app(Broom::class)->sweep(true); // leftovers must not be what keeps new pictures out
        }
        if ($full()) {
            $this->fail('พื้นที่เก็บรูปเต็มแล้ว ลบรูปหรือรถเก่าก่อน');
        }
    }

    /** Phones store "held sideways" as a note instead of turning the picture. */
    private function upright(GdImage $image, UploadedFile $file, int $type): GdImage
    {
        $turn = $type === IMAGETYPE_JPEG && function_exists('exif_read_data') ? (@exif_read_data($file->getRealPath())['Orientation'] ?? 1) : 1;
        $angle = [3 => 180, 6 => -90, 8 => 90][$turn] ?? 0;

        return $angle ? imagerotate($image, $angle, 0) : $image;
    }

    private function shrink(GdImage $image, int $maxSide): GdImage
    {
        $k = $maxSide / max(imagesx($image), imagesy($image));

        return $k < 1 ? imagescale($image, max(1, (int) round(imagesx($image) * $k)), max(1, (int) round(imagesy($image) * $k)), IMG_BICUBIC) : $image;
    }

    private function fail(string $message): never
    {
        throw ValidationException::withMessages(['file' => $message]);
    }
}
