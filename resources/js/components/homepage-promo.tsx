import { Content } from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

import {
    Dialog,
    DialogClose,
    DialogOverlay,
    DialogPortal,
    DialogTitle,
} from '@/components/ui/dialog';

export default function HomepagePromo() {
    return (
        <Dialog defaultOpen>
            <DialogPortal>
                <DialogOverlay className="z-[80] bg-black/60" />
                <Content
                    aria-describedby={undefined}
                    className="fixed left-1/2 top-1/2 z-[80] w-[calc(100%-2rem)] max-w-[min(1100px,calc((100dvh-2rem)*1566/1005))] -translate-x-1/2 -translate-y-1/2 outline-none"
                >
                    <DialogTitle className="sr-only">
                        Homepage promotion
                    </DialogTitle>
                    <img
                        src="/images/homepage/pef-qat-promo.jpeg"
                        alt="TestMaker PEF QAT Paper Generator for partner schools, classes 3–7. Generate print-ready papers in three steps. For a demo, call 0309-4688484."
                        width={1566}
                        height={1005}
                        className="block h-auto max-h-[calc(100dvh-2rem)] w-full rounded-xl object-contain shadow-2xl"
                    />
                    <DialogClose
                        aria-label="Close promotion"
                        className="group absolute -right-3.5 -top-3.5 inline-flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-none"
                    >
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-white shadow-md group-hover:bg-slate-700 group-focus-visible:ring-2 group-focus-visible:ring-blue-500 group-focus-visible:ring-offset-2">
                            <X aria-hidden="true" className="h-5 w-5" />
                        </span>
                    </DialogClose>
                </Content>
            </DialogPortal>
        </Dialog>
    );
}
