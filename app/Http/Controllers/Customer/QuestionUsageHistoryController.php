<?php

namespace App\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Support\QuestionUsageHistory;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class QuestionUsageHistoryController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $user = $request->user();

        return Inertia::render('customer/question-usage-history', [
            'entries' => QuestionUsageHistory::page($user),
            'questionsUsed' => QuestionUsageHistory::total($user),
        ]);
    }
}
