<?php

use App\Http\Middleware\AdminDoor;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\PostTooLargeException;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(api: __DIR__.'/../routes/api.php', apiPrefix: 'api')
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->trustProxies(at: (require __DIR__.'/../config/lot.php')['proxies'], headers: Request::HEADER_X_FORWARDED_FOR | Request::HEADER_X_FORWARDED_PROTO);
        $middleware->alias(['admin' => AdminDoor::class]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(fn () => true);
        // People read these on a phone in a car lot: say what to do, in Thai, and never show the raw error.
        $exceptions->render(fn (NotFoundHttpException $e) => response()->json(['message' => 'ไม่พบข้อมูลนี้ อาจถูกลบไปแล้ว'], 404));
        $exceptions->render(fn (ThrottleRequestsException $e) => response()->json(['message' => 'ส่งข้อมูลถี่เกินไป รอสักครู่แล้วลองใหม่'], 429, $e->getHeaders()));
        $exceptions->render(fn (PostTooLargeException $e) => response()->json(['message' => 'ไฟล์ใหญ่เกินไป'], 413));
        $exceptions->render(fn (QueryException $e) => response()->json(['message' => 'ฐานข้อมูลไม่ตอบ ลองใหม่อีกครั้ง'], 503));
    })->create();
