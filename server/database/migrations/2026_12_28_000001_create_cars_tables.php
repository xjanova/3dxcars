<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The live server is MariaDB 10.6 with explicit_defaults_for_timestamp off: a NOT NULL timestamp there
 * silently becomes ON UPDATE CURRENT_TIMESTAMP. Every timestamp below is nullable (timestamps(), softDeletes()).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cars', function (Blueprint $t) {
            $t->id();
            $t->string('slug', 60)->unique();
            // A draft starts from the camera, so everything a visitor needs may still be empty.
            $t->string('brand', 40)->nullable();
            $t->string('model', 60)->nullable();
            $t->unsignedSmallInteger('year')->nullable();
            $t->boolean('is_new')->default(false);
            $t->string('kind', 40)->nullable();
            $t->unsignedInteger('km')->nullable();
            $t->unsignedInteger('price')->nullable();
            $t->unsignedInteger('was_price')->nullable();
            $t->string('color', 40)->nullable();
            $t->string('fuel', 20)->nullable();
            $t->string('gear', 20)->nullable();
            $t->string('drive', 20)->nullable();
            $t->unsignedTinyInteger('seats')->nullable();
            $t->string('engine', 60)->nullable();
            $t->json('specs')->nullable();
            $t->json('tags')->nullable();
            $t->string('pitch', 300)->nullable();
            // how the lot shows it
            $t->string('shape', 20)->nullable();
            $t->string('paint', 20)->nullable();
            $t->json('colors')->nullable();
            $t->boolean('interactive')->default(false);
            $t->unsignedTinyInteger('slot')->nullable()->unique();
            $t->enum('status', ['draft', 'available', 'reserved', 'sold'])->default('draft');
            $t->boolean('sample')->default(false);
            $t->boolean('faces_checked')->default(false);
            $t->unsignedInteger('version')->default(1);
            $t->dateTime('published_at')->nullable();
            $t->timestamps();
            $t->softDeletes();
            $t->index(['status', 'price']);
            $t->index(['brand', 'model']);
        });

        // labelled points on a car that opens (engine bay, seats, ...)
        Schema::create('car_spots', function (Blueprint $t) {
            $t->id();
            $t->foreignId('car_id')->constrained()->cascadeOnDelete();
            $t->string('key', 20);
            $t->enum('tab', ['ext', 'int', 'bay', 'under']);
            $t->string('title', 60);
            $t->string('short', 80)->default('');
            $t->string('say', 300)->default('');
            $t->json('facts');
            $t->boolean('warn')->default(false);
            $t->json('place'); // position, direction and action, tied to the 3D model
            $t->unsignedSmallInteger('sort')->default(0);
            $t->timestamps();
            $t->unique(['car_id', 'key']);
        });

        // inspection results and known flaws
        Schema::create('car_checks', function (Blueprint $t) {
            $t->id();
            $t->foreignId('car_id')->constrained()->cascadeOnDelete();
            $t->string('title', 60);
            $t->string('detail', 160)->default('');
            $t->enum('level', ['ok', 'warn'])->default('ok');
            $t->unsignedSmallInteger('sort')->default(0);
            $t->timestamps();
        });

        // every picture file on disk, so space can be counted and leftovers removed
        Schema::create('car_files', function (Blueprint $t) {
            $t->id();
            $t->foreignId('car_id')->constrained()->cascadeOnDelete();
            $t->string('name', 60);
            $t->unsignedSmallInteger('w');
            $t->unsignedSmallInteger('h');
            $t->unsignedInteger('bytes');
            $t->timestamps();
            $t->unique(['car_id', 'name']);
        });

        Schema::create('car_photos', function (Blueprint $t) {
            $t->id();
            $t->foreignId('car_id')->constrained()->cascadeOnDelete();
            $t->enum('section', ['around', 'cabin', 'bay', 'marks', 'under', 'other']);
            $t->string('role', 20)->nullable(); // which guided shot this is: a0..a345 = degrees around the car, f0.. = not placed yet, f3-90 = somebody said it shows the right side
            $t->string('path', 160);
            $t->unsignedSmallInteger('w');
            $t->unsignedSmallInteger('h');
            $t->string('title', 60)->default('');
            $t->string('note', 200)->default('');
            $t->boolean('warn')->default(false);
            $t->boolean('cover')->default(false);
            $t->json('hot')->nullable();
            $t->json('pin')->nullable(); // where a flaw is on the 3D car: x y z in metres, then the way the surface faces
            $t->foreignId('parent_id')->nullable()->constrained('car_photos')->nullOnDelete(); // the wider picture this one is a part of
            $t->json('place')->nullable(); // where in it: six numbers, parts of this picture -> parts of the wider one. [] = somebody said it is in none
            $t->boolean('checked')->default(false); // a person confirmed that number plates and faces are hidden
            $t->unsignedSmallInteger('sort')->default(0);
            $t->timestamps();
            $t->softDeletes();
            $t->index(['car_id', 'section', 'sort']);
        });

        // pictures all around the car, evenly spaced: from a phone video, from eight photos, or from add.html
        Schema::create('car_spins', function (Blueprint $t) {
            $t->id();
            $t->foreignId('car_id')->constrained()->cascadeOnDelete();
            $t->enum('kind', ['closed', 'open'])->default('closed');
            $t->enum('source', ['video', 'photos', 'pack']);
            $t->unsignedSmallInteger('n');
            $t->unsignedSmallInteger('w');
            $t->unsignedSmallInteger('h');
            $t->unsignedTinyInteger('cols');
            $t->unsignedTinyInteger('rows');
            $t->string('base', 100);
            $t->string('atlas', 60);
            $t->json('files');
            $t->json('hot')->nullable();
            $t->boolean('checked')->default(false);
            $t->timestamps();
            $t->softDeletes();
            $t->index(['car_id', 'kind']);
        });

        // 3D shapes of exact models, found online or bought, used as the first guess when a car is scanned
        Schema::create('shapes', function (Blueprint $t) {
            $t->id();
            $t->string('brand', 40);
            $t->string('model', 60);
            $t->string('years', 20)->default('');
            $t->string('title', 160)->default('');
            $t->enum('licence', ['cc-by', 'cc0', 'own']);
            $t->string('author', 80)->default('');
            $t->string('url', 200)->default('');
            $t->string('file', 60);
            $t->unsignedInteger('bytes');
            $t->json('size'); // length, height, width in metres
            $t->timestamps();
            $t->softDeletes();
            $t->index(['brand', 'model']);
        });

        // the car itself in 3D, carved and wrapped from its own photos in the browser of whoever took them
        Schema::create('car_scans', function (Blueprint $t) {
            $t->id();
            $t->foreignId('car_id')->constrained()->cascadeOnDelete();
            $t->foreignId('shape_id')->nullable()->constrained('shapes')->nullOnDelete();
            $t->string('kind', 20);
            $t->string('mesh', 60);
            $t->string('skin', 60);
            $t->json('size');
            $t->unsignedTinyInteger('quality'); // percent of the pictures that lie where the shape says
            $t->char('paint', 7)->default('');
            $t->json('views'); // photo id, degrees, percent
            $t->json('borrowed')->nullable(); // sides without a photo, shown with the picture of the other side
            $t->boolean('checked')->default(false);
            $t->timestamps();
            $t->softDeletes();
        });

        // full 360 pictures from a seat; waiting for a 360 camera
        Schema::create('car_panos', function (Blueprint $t) {
            $t->id();
            $t->foreignId('car_id')->constrained()->cascadeOnDelete();
            $t->enum('seat', ['driver', 'passenger', 'rear']);
            $t->string('base', 100);
            $t->string('file', 60);
            $t->string('small', 60);
            $t->decimal('yaw', 6, 2)->default(0);
            $t->json('hot')->nullable();
            $t->timestamps();
            $t->unique(['car_id', 'seat']);
        });

        // what changed, when and from what kind of device; "before" is enough to go back
        Schema::create('car_revisions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('car_id')->constrained()->cascadeOnDelete();
            $t->string('action', 20);
            $t->string('summary', 300);
            $t->json('before')->nullable();
            $t->string('device', 40)->default('');
            $t->char('visitor', 8)->default('');
            $t->timestamps();
            $t->index(['car_id', 'id']);
        });
    }

    public function down(): void
    {
        foreach (['car_revisions', 'car_panos', 'car_scans', 'shapes', 'car_spins', 'car_photos', 'car_files', 'car_checks', 'car_spots', 'cars'] as $name) {
            Schema::dropIfExists($name);
        }
    }
};
