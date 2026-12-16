<?php

namespace App\Support\MockTests;

use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Reader\Xlsx as Reader;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Style\NumberFormat;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx as Writer;
use Throwable;
use ZipArchive;

class StudentSpreadsheet
{
    private const HEADERS = ['Student name', 'Roll number', 'Password', 'Parent WhatsApp (optional)'];

    private const LIMIT = 50;

    public function writeTemplate(): void
    {
        $book = new Spreadsheet;
        $sheet = $book->getActiveSheet()->setTitle('Students');
        $sheet->fromArray(self::HEADERS);
        $sheet->freezePane('A2');
        $sheet->getRowDimension(1)->setRowHeight(25);
        $sheet->getStyle('A1:D1')->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '1246C9']],
            'alignment' => ['vertical' => 'center'],
        ]);
        foreach (['A' => 36, 'B' => 20, 'C' => 25, 'D' => 34] as $column => $width) {
            $sheet->getColumnDimension($column)->setWidth($width);
        }
        $sheet->getStyle('A2:D'.(self::LIMIT + 1))->getNumberFormat()->setFormatCode(NumberFormat::FORMAT_TEXT);
        (new Writer($book))->save('php://output');
    }

    /** @return array<int, array{name: string, roll_number: string, password: string, parent_whatsapp: ?string}> */
    public function read(UploadedFile $file): array
    {
        try {
            $path = $file->getRealPath();
            $this->checkArchive($path);
            $reader = (new Reader)->setReadDataOnly(true)->setReadEmptyCells(false);
            $sheets = $reader->listWorksheetInfo($path);
            if (count($sheets) !== 1 || $sheets[0]['totalColumns'] > count(self::HEADERS)) {
                $this->invalid('Use the downloaded template with one sheet.');
            }
            if ($sheets[0]['totalRows'] > self::LIMIT + 1) {
                $this->invalid('Use the first '.self::LIMIT.' rows below the header. Split larger classes into separate files.');
            }

            $book = $reader->load($path);
            $sheet = $book->getSheet(0);
            $last = $sheet->getHighestDataRow();
            $lastColumn = $sheet->getHighestDataColumn();
            $headers = $lastColumn === 'C' ? array_slice(self::HEADERS, 0, 3) : self::HEADERS;
            if ($last > self::LIMIT + 1 || ! in_array($lastColumn, ['C', 'D'], true)
                || $sheet->rangeToArray('A1:'.$lastColumn.'1', null, false, false)[0] !== $headers) {
                $this->invalid('Keep the original template headers and fill in only the rows below them.');
            }
            $rows = [];
            for ($line = 2; $line <= $last; $line++) {
                $values = [];
                foreach (['A', 'B', 'C', 'D'] as $column) {
                    $cell = $sheet->getCell($column.$line);
                    if (in_array($cell->getDataType(), [DataType::TYPE_FORMULA, DataType::TYPE_ERROR, DataType::TYPE_BOOL], true)) {
                        $this->invalid("Row {$line} — Enter plain text or numbers in column {$column}.");
                    }
                    $values[] = (string) $cell->getValue();
                }
                [$name, $roll, $password, $phone] = $values;
                if (trim($name.$roll.$password.$phone) !== '') {
                    $rows[$line] = [
                        'name' => trim($name), 'roll_number' => trim($roll), 'password' => $password,
                        'parent_whatsapp' => trim($phone) === '' ? null : trim($phone),
                    ];
                }
            }
            if (! $rows) {
                $this->invalid('Add at least one student below the header.');
            }

            return $rows;
        } catch (ValidationException $exception) {
            throw $exception;
        } catch (Throwable) {
            $this->invalid('Unable to read this workbook. Use the downloaded Excel template (.xlsx).');
        } finally {
            if (isset($book)) {
                $book->disconnectWorksheets();
            }
        }
    }

    private function checkArchive(string $path): void
    {
        // Bound the expanded workbook size before parsing its XML.
        $zip = new ZipArchive;
        if ($zip->open($path) !== true) {
            $this->invalid('Upload a valid Excel workbook (.xlsx).');
        }
        $bytes = 0;
        for ($index = 0; $index < $zip->numFiles; $index++) {
            $bytes += $zip->statIndex($index)['size'];
            if ($bytes > 4 * 1024 * 1024) {
                $this->invalid('This workbook is too large. Copy the student details into a fresh template.');
            }
        }
        $zip->close();
    }

    private function invalid(string $message): never
    {
        throw ValidationException::withMessages(['file' => $message]);
    }
}
