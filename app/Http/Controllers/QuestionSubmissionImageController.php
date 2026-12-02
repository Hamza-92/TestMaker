<?php

namespace App\Http\Controllers;

use App\Models\QuestionSubmission;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

class QuestionSubmissionImageController extends Controller
{
    public function store(Request $request, ?QuestionSubmission $submission = null): JsonResponse
    {
        abort_if($submission !== null && $submission->status !== QuestionSubmission::PENDING, 409);
        $image = $request->validate([
            'file' => ['required', 'image', 'mimes:jpeg,png,webp,gif', 'max:4096'],
        ])['file'];
        $id = (string) Str::uuid();
        DB::table('question_submission_images')->insert([
            'id' => $id,
            'user_id' => $submission?->user_id ?? $request->user()->id,
            'mime_type' => $image->getMimeType(),
            'data' => base64_encode($image->get()),
            'created_at' => now(),
        ]);

        return response()->json(['location' => route('question-submission-images.show', $id, false)], 201);
    }

    public function show(Request $request, string $image): Response
    {
        $user = $request->user();
        $canReview = $user->isSuperAdmin() && $user->isActive() && Gate::allows('questions.view');
        $asset = DB::table('question_submission_images')->where('id', $image)
            ->when(! $canReview, fn ($query) => $query->where('user_id', $user->id))->first(['mime_type', 'data']);
        abort_unless($asset !== null && $user->isActive(), 404);

        return response(base64_decode($asset->data, true), 200, [
            'Content-Type' => $asset->mime_type,
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
