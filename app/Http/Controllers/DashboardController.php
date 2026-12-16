<?php

namespace App\Http\Controllers;

use App\Enums\UserType;
use App\Support\CustomerDashboardData;
use App\Support\Qat\QatAccess;
use App\Support\SuperadminDashboardSummary;
use Inertia\Inertia;

class DashboardController extends Controller
{
    public function index()
    {
        $user = auth()->user();

        if (in_array($user->user_type, [UserType::SuperAdmin, UserType::Staff])) {
            return Inertia::render('dashboard', [
                'summary' => SuperadminDashboardSummary::for($user),
                'trends' => SuperadminDashboardSummary::trendsFor($user),
                'subscriptionStatus' => SuperadminDashboardSummary::subscriptionStatusFor($user),
                'recentEmployeeActivity' => SuperadminDashboardSummary::recentEmployeeActivityFor($user),
                'paymentsToReview' => SuperadminDashboardSummary::paymentsToReviewFor($user),
                'rejectedPayments' => SuperadminDashboardSummary::rejectedPaymentsFor($user),
                'expiringSubscriptions' => SuperadminDashboardSummary::expiringSubscriptionsFor($user),
                'recentExpiredCustomers' => SuperadminDashboardSummary::recentExpiredCustomersFor($user),
            ]);
        }

        if ($user->isMockTestParent()) {
            return redirect()->route('customer.mock-tests.index');
        }

        if (QatAccess::only($user)) {
            return redirect()->route('customer.qat.index');
        }

        return Inertia::render(
            'customer/dashboard-view',
            CustomerDashboardData::for($user),
        );
    }
}
