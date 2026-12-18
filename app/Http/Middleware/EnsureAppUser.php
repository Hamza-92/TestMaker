<?php

namespace App\Http\Middleware;

use App\Enums\UserType;
use App\Support\MockTests\MockTestPlans;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureAppUser
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user || in_array($user->user_type, [UserType::SuperAdmin, UserType::Staff])) {
            return redirect('/dashboard');
        }

        if (MockTestPlans::for($user)->only() && ! $request->routeIs('customer.mock-tests.*', 'customer.profile', 'customer.profile.update')) {
            abort(403);
        }

        return $next($request);
    }
}
