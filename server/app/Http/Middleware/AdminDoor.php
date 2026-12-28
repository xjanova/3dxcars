<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The only door to the back office. There is no login yet, so this just keeps other web sites and
 * plain form posts out. When logins arrive, the check goes here and nothing else has to move.
 */
class AdminDoor
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! config('lot.admin_open')) {
            return response()->json(['message' => 'หลังบ้านปิดอยู่'], 403);
        }
        $origin = $request->headers->get('Origin');
        $sameSite = $origin === null || parse_url($origin, PHP_URL_HOST) === $request->getHost();
        // A page on another site cannot send this header without asking first, and nothing here answers such a request.
        if ($request->header('X-3DX') !== '1' || ! $sameSite) {
            return response()->json(['message' => 'เปิดหน้านี้จากเว็บ 3DxCars เท่านั้น'], 403);
        }

        $response = $next($request);
        $response->headers->set('Cache-Control', 'no-store');

        return $response;
    }
}
