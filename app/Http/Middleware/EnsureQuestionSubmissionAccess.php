<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureQuestionSubmissionAccess
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_unless($request->user()?->canSubmitQuestions(), 403, 'An active paid subscription is required to use My Questions.');

        return $next($request);
    }
}
