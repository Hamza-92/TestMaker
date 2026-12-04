<?php

namespace App\Enums;

enum PaymentMethod: string
{
    case Cash = 'cash';
    case BankTransfer = 'bank_transfer';
    case Online = 'online';
    case Cheque = 'cheque';
    case JazzCash = 'jazzcash';
    case Easypaisa = 'easypaisa';

    public function label(): string
    {
        return match ($this) {
            self::Cash => 'Cash',
            self::BankTransfer => 'Bank Transfer',
            self::Online => 'Online',
            self::Cheque => 'Cheque',
            self::JazzCash => 'JazzCash',
            self::Easypaisa => 'Easypaisa',
        };
    }

    public static function options(): array
    {
        return array_map(
            fn (self $method): array => ['value' => $method->value, 'label' => $method->label()],
            self::cases(),
        );
    }
}
