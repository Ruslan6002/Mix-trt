# Локальные зависимости

Все ресурсы выполняются и кэшируются с origin MIX Assistant. Во время OCR изображение не отправляется поставщику библиотеки. Проверенные SHA-256 поставляемых файлов находятся в ASSET_HASHES.json; Service Worker проверяет их при установке.

| Ресурс | Закреплённая версия / источник | Лицензия |
| --- | --- | --- |
| SheetJS CE | 0.20.3, официальный npm tarball cdn.sheetjs.com | Apache-2.0, vendor/LICENSE-SheetJS.txt |
| PDF.js | pdfjs-dist 4.10.38, npm | Apache-2.0, vendor/pdf/LICENSE |
| Tesseract.js | 5.1.1, npm | Apache-2.0, vendor/ocr/LICENSE |
| Tesseract.js-core | 5.1.1, LSTM и SIMD LSTM | Apache-2.0, vendor/ocr/CORE-LICENSE |
| Языковые данные rus/eng | @tesseract.js-data/rus и eng 1.0.0, 4.0.0_best_int | Apache-2.0 (Tesseract tessdata) |

Официальные проекты: [SheetJS](https://git.sheetjs.com/sheetjs/sheetjs), [PDF.js](https://github.com/mozilla/pdf.js), [Tesseract.js](https://github.com/naptha/tesseract.js), [Tesseract.js-core](https://github.com/naptha/tesseract.js-core), [языковые данные](https://github.com/naptha/tessdata).

Сборка содержит примерно 22 МБ библиотек и моделей. Работа OCR требует памяти и времени устройства. Worker завершается после пакета фотографий; постоянного облачного распознавания нет. Неподдерживаемые PDF, особенно сканы и нестандартные шрифты, не объявляются успешно распознанными.

Аудит npm проверяет зависимости разработки из lockfile. Он не является полным аудитом бинарного WebAssembly и изображений. Новые зависимости не загружаются автоматически из CDN при ежедневной работе.
