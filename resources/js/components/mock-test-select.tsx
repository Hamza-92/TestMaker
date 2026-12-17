import type { LucideIcon } from 'lucide-react';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

interface Props {
    label: string;
    options: { value: string; label: string }[];
    icon?: LucideIcon;
    id?: string;
    name?: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
    invalid?: boolean;
    className?: string;
}

export function MockTestSelect({
    label,
    options,
    icon: Icon,
    id,
    name,
    value,
    onChange,
    placeholder,
    required,
    disabled,
    invalid,
    className,
}: Props) {
    // Radix reserves the empty string for placeholders. Keep "All" as an
    // actual selectable item while submitting the original empty filter.
    const itemValue = (raw: string) => 'item:' + raw;

    return (
        <>
            {name && <input type="hidden" name={name} value={value} />}
            <Select
                disabled={disabled}
                required={required}
                value={placeholder && !value ? '' : itemValue(value)}
                onValueChange={(key) => onChange(key.slice('item:'.length))}
            >
                <SelectTrigger
                    id={id}
                    aria-label={label}
                    aria-invalid={invalid}
                    className={cn(
                        'cursor-pointer rounded-xl border-slate-200 bg-white font-medium text-slate-800 shadow-sm hover:border-brand-300 focus-visible:ring-brand-500/20 data-[size=default]:h-10 data-[state=open]:border-brand-500 data-[state=open]:ring-2 data-[state=open]:ring-brand-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 [&>[data-slot=select-value]]:min-w-0 [&>[data-slot=select-value]]:flex-1 [&>[data-slot=select-value]]:truncate [&>svg:last-child]:opacity-80 data-[state=open]:[&>svg:last-child]:rotate-180 motion-safe:[&>svg:last-child]:transition-transform',
                        className,
                    )}
                >
                    {Icon && (
                        <Icon
                            aria-hidden="true"
                            className="hidden size-4 text-brand-600 dark:text-brand-400 sm:block"
                        />
                    )}
                    <SelectValue placeholder={placeholder} />
                </SelectTrigger>
                <SelectContent
                    align="start"
                    avoidCollisions
                    collisionPadding={10}
                    className="z-[100] max-h-[min(18rem,var(--radix-select-content-available-height))] w-[var(--radix-select-trigger-width)] rounded-xl border-slate-200 bg-white p-0.5 text-slate-700 shadow-xl shadow-brand-950/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                    {options.map((option) => (
                        <SelectItem
                            key={option.value}
                            value={itemValue(option.value)}
                            className="min-h-9 cursor-pointer rounded-lg py-2 pl-3 outline-none transition-colors focus:bg-brand-50 focus:text-brand-800 data-[state=checked]:bg-brand-100 data-[state=checked]:font-semibold data-[state=checked]:text-brand-800 dark:focus:bg-slate-800 dark:focus:text-white dark:data-[state=checked]:bg-brand-500/20 dark:data-[state=checked]:text-brand-200 [&>span:last-child]:break-all [&_svg]:!text-brand-600 dark:[&_svg]:!text-brand-300"
                        >
                            {/\p{Script=Arabic}/u.test(option.label) ? (
                                <bdi
                                    lang="ur"
                                    className="truncate font-['Jameel_Noori_Nastaleeq',serif] text-lg/7 font-normal"
                                >
                                    {option.label}
                                </bdi>
                            ) : (
                                option.label
                            )}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </>
    );
}
