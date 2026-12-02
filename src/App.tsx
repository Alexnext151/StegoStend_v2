import { useState } from 'react';

type Tab = 'overview' | 'esp32' | 'python' | 'architecture' | 'usage';

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('overview');

  const tabs: { id: Tab; label: string; icon: string }[] = [
    { id: 'overview', label: 'Обзор', icon: '📋' },
    { id: 'architecture', label: 'Архитектура', icon: '🏗️' },
    { id: 'esp32', label: 'ESP32 Скетч', icon: '📟' },
    { id: 'python', label: 'Python Верификация', icon: '🐍' },
    { id: 'usage', label: 'Использование', icon: '🚀' },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white">
      {/* Header */}
      <header className="border-b border-slate-700/50 backdrop-blur-sm bg-slate-900/50 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center gap-4">
          <div className="text-3xl">🔐</div>
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
              ESP32-CAM Watermark Authentication
            </h1>
            <p className="text-sm text-slate-400">
              Semi-Fragile Digital Watermarking System
            </p>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="max-w-7xl mx-auto px-4 pt-6">
        <div className="flex gap-1 overflow-x-auto pb-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${
                activeTab === tab.id
                  ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              <span className="mr-2">{tab.icon}</span>
              {tab.label}
            </button>
          ))}
        </div>
      </nav>

      {/* Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        {activeTab === 'overview' && <OverviewTab />}
        {activeTab === 'architecture' && <ArchitectureTab />}
        {activeTab === 'esp32' && <ESP32Tab />}
        {activeTab === 'python' && <PythonTab />}
        {activeTab === 'usage' && <UsageTab />}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-700/50 mt-16">
        <div className="max-w-7xl mx-auto px-4 py-6 text-center text-slate-500 text-sm">
          ESP32-CAM Semi-Fragile Watermarking • DCT Domain • SHA-256 Content-Dependent
        </div>
      </footer>
    </div>
  );
}

function OverviewTab() {
  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <div className="bg-gradient-to-r from-cyan-500/10 to-blue-500/10 border border-cyan-500/20 rounded-2xl p-8">
        <h2 className="text-2xl font-bold mb-4">Полухрупкий цифровой водяной знак</h2>
        <p className="text-slate-300 leading-relaxed max-w-3xl">
          Система проверки подлинности изображений на базе ESP32-CAM с использованием 
          DCT-доменного полухрупкого водяного знака. ЦВЗ привязан к содержимому каждого 
          блока через SHA-256, что позволяет обнаруживать и локализовать подделки.
        </p>
        <div className="flex gap-4 mt-6 flex-wrap">
          <Badge color="cyan">OV2640 Grayscale</Badge>
          <Badge color="blue">8×8 Block DCT</Badge>
          <Badge color="purple">SHA-256</Badge>
          <Badge color="green">JPEG Q=85</Badge>
          <Badge color="amber">BER Analysis</Badge>
        </div>
      </div>

      {/* Key Features */}
      <div className="grid md:grid-cols-3 gap-6">
        <FeatureCard
          icon="📸"
          title="Захват и встраивание"
          description="ESP32-CAM захватывает кадр 320×240, разбивает на 1200 блоков 8×8 и встраивает биты ЦВЗ в DCT-коэффициенты"
        />
        <FeatureCard
          icon="🔒"
          title="Привязка к содержимому"
          description="Каждый бит ЦВЗ генерируется через SHA-256 от среднего значения блока + секретный ключ"
        />
        <FeatureCard
          icon="🔍"
          title="Верификация и локализация"
          description="Python-скрипт извлекает биты, вычисляет BER и визуализирует карту подлинности"
        />
      </div>

      {/* Parameters Table */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-cyan-400">Параметры системы</h3>
        <div className="grid md:grid-cols-2 gap-4">
          <ParamRow label="Разрешение" value="320×240 (QVGA)" />
          <ParamRow label="Формат пикселей" value="Grayscale (8-bit)" />
          <ParamRow label="Размер блока" value="8×8 пикселей" />
          <ParamRow label="Количество блоков" value="40×30 = 1200" />
          <ParamRow label="Пара коэффициентов" value="(3,2) и (2,3)" />
          <ParamRow label="Порог Δ (delta)" value="15" />
          <ParamRow label="JPEG качество" value="85" />
          <ParamRow label="Уровень квантования" value="8" />
          <ParamRow label="Хеш-функция" value="SHA-256 (mbedtls)" />
          <ParamRow label="PSRAM" value="Обязательна" />
        </div>
      </div>

      {/* Semi-fragile explanation */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-amber-400">Почему «полухрупкий»?</h3>
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <h4 className="font-medium text-green-400 mb-2">✓ Выживает при:</h4>
            <ul className="text-slate-300 space-y-1 text-sm">
              <li>• JPEG-сжатии с quality ≥ 85</li>
              <li>• Небольшом изменении яркости/контраста</li>
              <li>• Лёгком шуме сенсора</li>
              <li>• Перекодировании (transcoding)</li>
            </ul>
          </div>
          <div>
            <h4 className="font-medium text-red-400 mb-2">✗ Разрушается при:</h4>
            <ul className="text-slate-300 space-y-1 text-sm">
              <li>• Сплайсинге (замена области)</li>
              <li>• Удалении/добавлении объектов</li>
              <li>• Агрессивном JPEG (quality &lt; 60)</li>
              <li>• Геометрических трансформациях</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function ArchitectureTab() {
  return (
    <div className="space-y-8">
      <h2 className="text-2xl font-bold">Архитектура системы</h2>
      
      {/* Pipeline Diagram */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6 overflow-x-auto">
        <h3 className="text-lg font-semibold mb-6 text-cyan-400">Конвейер обработки</h3>
        <div className="flex items-center gap-2 min-w-[800px] flex-wrap justify-center">
          <PipelineStep num={1} title="Захват кадра" desc="OV2640 → Grayscale 320×240" color="cyan" />
          <Arrow />
          <PipelineStep num={2} title="Разбиение на блоки" desc="40×30 блоков 8×8" color="blue" />
          <Arrow />
          <PipelineStep num={3} title="DCT 8×8" desc="Прямое целочисленное DCT" color="purple" />
          <Arrow />
          <PipelineStep num={4} title="Генерация ЦВЗ" desc="SHA-256(avg, key)" color="green" />
          <Arrow />
          <PipelineStep num={5} title="Встраивание" desc="Модификация C(3,2)↔C(2,3)" color="amber" />
          <Arrow />
          <PipelineStep num={6} title="IDCT + JPEG" desc="Обратное DCT → fmt2jpg()" color="red" />
        </div>
      </div>

      {/* DCT Embedding Detail */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-purple-400">Встраивание в DCT-домене</h3>
        <div className="grid md:grid-cols-2 gap-8">
          <div>
            <h4 className="font-medium text-slate-200 mb-3">Принцип модификации пары коэффициентов</h4>
            <div className="bg-slate-900 rounded-lg p-4 font-mono text-sm space-y-2">
              <p className="text-slate-400">// Для каждого блока 8×8:</p>
              <p><span className="text-cyan-400">c1</span> = DCT[3][2]  <span className="text-slate-500">// среднечастотный</span></p>
              <p><span className="text-cyan-400">c2</span> = DCT[2][3]  <span className="text-slate-500">// среднечастотный</span></p>
              <p className="text-slate-400 mt-2">// Встраивание бита:</p>
              <p><span className="text-green-400">if</span> bit == 1: <span className="text-amber-400">c1 - c2 ≥ Δ</span></p>
              <p><span className="text-green-400">if</span> bit == 0: <span className="text-amber-400">c1 - c2 ≤ -Δ</span></p>
              <p className="text-slate-400 mt-2">// Δ = 15 (порог устойчивости)</p>
            </div>
          </div>
          <div>
            <h4 className="font-medium text-slate-200 mb-3">8×8 DCT блок коэффициентов</h4>
            <div className="grid grid-cols-8 gap-0.5">
              {Array.from({ length: 64 }, (_, i) => {
                const row = Math.floor(i / 8);
                const col = i % 8;
                const isEmbed = (row === 3 && col === 2) || (row === 2 && col === 3);
                const isDC = row === 0 && col === 0;
                const isLowFreq = row + col <= 3;
                return (
                  <div
                    key={i}
                    className={`w-8 h-8 flex items-center justify-center text-xs font-mono rounded-sm ${
                      isEmbed
                        ? 'bg-amber-500/40 border border-amber-400 text-amber-300'
                        : isDC
                        ? 'bg-cyan-500/30 border border-cyan-400/50 text-cyan-300'
                        : isLowFreq
                        ? 'bg-blue-500/20 border border-blue-400/30 text-blue-300'
                        : 'bg-slate-700/50 border border-slate-600/30 text-slate-500'
                    }`}
                  >
                    {isEmbed ? '★' : isDC ? 'DC' : `${row},${col}`}
                  </div>
                );
              })}
            </div>
            <div className="flex gap-4 mt-3 text-xs">
              <span className="flex items-center gap-1"><span className="w-3 h-3 bg-amber-500/40 border border-amber-400 rounded-sm"></span> Встраивание</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 bg-cyan-500/30 border border-cyan-400/50 rounded-sm"></span> DC</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 bg-blue-500/20 border border-blue-400/30 rounded-sm"></span> Низкие частоты</span>
            </div>
          </div>
        </div>
      </div>

      {/* SHA-256 Bit Generation */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-green-400">Генерация битов ЦВЗ (SHA-256)</h3>
        <div className="bg-slate-900 rounded-lg p-4 font-mono text-sm">
          <p className="text-slate-400">// Формирование хеш-входа для блока i:</p>
          <p className="mt-2"><span className="text-cyan-400">hash_input</span> = [</p>
          <p className="ml-4"><span className="text-amber-400">block_index</span> (2 байта),</p>
          <p className="ml-4"><span className="text-amber-400">quantized_avg</span> = avg_pixel / 8 (1 байт),</p>
          <p className="ml-4"><span className="text-amber-400">quant_level</span> = 8 (1 байт),</p>
          <p className="ml-4"><span className="text-green-400">SECRET_KEY</span> (24 байта)</p>
          <p>]</p>
          <p className="mt-2"><span className="text-cyan-400">hash</span> = SHA-256(hash_input)</p>
          <p><span className="text-cyan-400">bit</span> = hash[i % 256] <span className="text-slate-500">// 1 бит из хеша</span></p>
        </div>
        <p className="text-slate-400 text-sm mt-4">
          💡 Привязка к содержимому: если пиксели блока изменены → среднее изменится → 
          хеш изменится → ожидаемый бит не совпадёт с извлечённым → блок помечен как подделанный
        </p>
      </div>

      {/* Verification Pipeline */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-red-400">Конвейер верификации (Python)</h3>
        <div className="flex items-center gap-2 flex-wrap justify-center">
          <PipelineStep num={1} title="Получение JPEG" desc="HTTP GET /capture" color="cyan" />
          <Arrow />
          <PipelineStep num={2} title="Декодирование" desc="JPEG → Grayscale" color="blue" />
          <Arrow />
          <PipelineStep num={3} title="Извлечение битов" desc="DCT → сравнение C(3,2)↔C(2,3)" color="purple" />
          <Arrow />
          <PipelineStep num={4} title="Генерация ожидаемых" desc="SHA-256 от блоков" color="green" />
          <Arrow />
          <PipelineStep num={5} title="Расчёт BER" desc="Сравнение битов" color="amber" />
          <Arrow />
          <PipelineStep num={6} title="Карта подлинности" desc="Визуализация ошибок" color="red" />
        </div>
      </div>
    </div>
  );
}

function ESP32Tab() {
  return (
    <div className="space-y-8">
      <h2 className="text-2xl font-bold">Скетч ESP32-CAM</h2>
      
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-cyan-400">Основные компоненты</h3>
        <div className="grid md:grid-cols-2 gap-4">
          <CodeBlock
            title="Инициализация камеры"
            code={`camera_config_t config;
config.pixel_format = PIXFORMAT_GRAYSCALE;
config.frame_size = FRAMESIZE_QVGA;  // 320x240
config.fb_location = CAMERA_FB_IN_PSRAM;
config.fb_count = 2;
config.grab_mode = CAMERA_GRAB_LATEST;`}
          />
          <CodeBlock
            title="DCT-встраивание"
            code={`// Forward DCT 8x8
dct2d_forward(block, coeffs);

// Embed bit
if (bit == 1) {
  // Ensure C(3,2) - C(2,3) >= DELTA
  if (diff < DELTA) adjust(coeffs);
} else {
  // Ensure C(3,2) - C(2,3) <= -DELTA
  if (diff > -DELTA) adjust(coeffs);
}

// Inverse DCT
dct2d_inverse(coeffs, block);`}
          />
          <CodeBlock
            title="SHA-256 генерация (mbedtls)"
            code={`mbedtls_sha256_context ctx;
mbedtls_sha256_init(&ctx);
mbedtls_sha256_starts(&ctx, 0);
mbedtls_sha256_update(&ctx, input, len);
mbedtls_sha256_finish(&ctx, hash);
mbedtls_sha256_free(&ctx);`}
          />
          <CodeBlock
            title="JPEG + HTTP сервер"
            code={`fmt2jpg(frame->buf, frame->len,
  320, 240, PIXFORMAT_GRAYSCALE,
  85, &jpeg_buf, &jpeg_len);

httpd_resp_set_type(req, "image/jpeg");
httpd_resp_send(req, jpeg_buf, jpeg_len);`}
          />
        </div>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-amber-400">HTTP Endpoints</h3>
        <div className="space-y-3">
          <Endpoint method="GET" path="/" desc="Веб-интерфейс с кнопками захвата" />
          <Endpoint method="GET" path="/capture" desc="Захват + ЦВЗ + JPEG → ответ image/jpeg" />
          <Endpoint method="GET" path="/info" desc="JSON с параметрами системы и состоянием" />
          <Endpoint method="GET" path="/watermark_bits" desc="Встроенные биты ЦВЗ в hex формате" />
        </div>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-green-400">Замеры времени</h3>
        <div className="bg-slate-900 rounded-lg p-4 font-mono text-sm">
          <p className="text-slate-500">========== TIMING ==========</p>
          <p><span className="text-cyan-400">  Capture:</span>      <span className="text-white">   78 ms</span></p>
          <p><span className="text-cyan-400">  WM Embed:</span>     <span className="text-white"> 2847 ms</span></p>
          <p><span className="text-cyan-400">  JPEG Comp:</span>    <span className="text-white">  156 ms</span></p>
          <p><span className="text-cyan-400">  Total:</span>        <span className="text-white"> 3081 ms</span></p>
          <p><span className="text-cyan-400">  JPEG size:</span>    <span className="text-white">23456 bytes</span></p>
          <p><span className="text-cyan-400">  Blocks:</span>       <span className="text-white"> 1200</span></p>
          <p className="text-slate-500">============================</p>
        </div>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-purple-400">Целочисленный DCT 8×8</h3>
        <p className="text-slate-300 text-sm mb-4">
          Реализация быстрого целочисленного DCT на основе алгоритма Лоэффлера. 
          Все вычисления выполняются в int16_t с масштабированием через сдвиги ({'>>8'}).
          Не использует floating-point — критично для производительности на ESP32.
        </p>
        <div className="bg-slate-900 rounded-lg p-4 font-mono text-xs overflow-x-auto">
          <pre className="text-slate-300">{`// 1D Forward DCT (8 точек)
// Stage 1: Butterfly
s0 = data[0] + data[7]    s7 = data[0] - data[7]
s1 = data[1] + data[6]    s6 = data[1] - data[6]
s2 = data[2] + data[5]    s5 = data[2] - data[5]
s3 = data[3] + data[4]    s4 = data[3] - data[4]

// Stage 2: Even/Odd separation
t0 = s0+s3  t1 = s1+s2  t2 = s1-s2  t3 = s0-s3
t4 = s4+s5  t5 = s6+s7

// Stage 3: Rotation (odd part)
r1 = (s5*181>>8) + (t4-s5)*76>>8
r2 = (s6*181>>8) - (t5-s6)*76>>8

// Output: tmp[0..7] with sqrt(2/N) scaling`}</pre>
        </div>
      </div>
    </div>
  );
}

function PythonTab() {
  return (
    <div className="space-y-8">
      <h2 className="text-2xl font-bold">Python скрипт верификации</h2>
      
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-cyan-400">Основные функции</h3>
        <div className="space-y-4">
          <FunctionCard
            name="extract_watermark_bits_vectorized()"
            desc="Векторизованное извлечение битов из DCT-коэффициентов всех блоков"
            details="Использует cv2.dct() для пакетной обработки. Сравнивает C(3,2) и C(2,3) для определения бита."
          />
          <FunctionCard
            name="generate_all_watermark_bits()"
            desc="Генерация ожидаемых битов через SHA-256"
            details="Для каждого блока вычисляет хеш от (index, quantized_avg, key) и извлекает 1 бит."
          />
          <FunctionCard
            name="calculate_ber()"
            desc="Расчёт Bit Error Rate"
            details="BER = (количество несовпадающих бит) / (общее количество бит). Определяет статус аутентификации."
          />
          <FunctionCard
            name="visualize_authenticity_map()"
            desc="Визуализация карты подлинности"
            details="Создаёт 4-панельный график: оригинал, карта с красными блоками, тепловая карта ошибок, статистика."
          />
        </div>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-amber-400">Пороги BER</h3>
        <div className="flex gap-4 flex-wrap">
          <div className="flex-1 min-w-[200px] bg-green-500/10 border border-green-500/30 rounded-lg p-4">
            <div className="text-green-400 font-bold text-lg">AUTHENTIC</div>
            <div className="text-slate-300 text-sm mt-1">BER &lt; 10%</div>
            <div className="text-slate-500 text-xs mt-2">Изображение подлинное, ЦВЗ успешно извлечён</div>
          </div>
          <div className="flex-1 min-w-[200px] bg-amber-500/10 border border-amber-500/30 rounded-lg p-4">
            <div className="text-amber-400 font-bold text-lg">SUSPICIOUS</div>
            <div className="text-slate-300 text-sm mt-1">10% ≤ BER &lt; 25%</div>
            <div className="text-slate-500 text-xs mt-2">Возможны незначительные изменения или сильное сжатие</div>
          </div>
          <div className="flex-1 min-w-[200px] bg-red-500/10 border border-red-500/30 rounded-lg p-4">
            <div className="text-red-400 font-bold text-lg">TAMPERED</div>
            <div className="text-slate-300 text-sm mt-1">BER ≥ 25%</div>
            <div className="text-slate-500 text-xs mt-2">Изображение подделано, целостность нарушена</div>
          </div>
        </div>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-green-400">Пример вывода</h3>
        <div className="bg-slate-900 rounded-lg p-4 font-mono text-sm overflow-x-auto">
          <pre className="text-slate-300">{`==================================================
WATERMARK VERIFICATION
==================================================

[1/4] Extracting watermark bits from DCT coefficients...
      Extraction time: 0.042s
      Blocks processed: 1200

[2/4] Generating expected watermark bits (SHA-256)...
      Using reference bits from ESP32
      Generation time: 0.008s

[3/4] Calculating Bit Error Rate...
      BER: 0.0000%
      Errors: 0/1200
      Status: AUTHENTIC
      BER=0.0000 (0.00%) - Image is authentic

[4/4] Summary
--------------------------------------------------

==================================================
✓ IMAGE IS AUTHENTIC
==================================================`}</pre>
        </div>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-purple-400">Визуализация</h3>
        <p className="text-slate-300 text-sm mb-4">
          Скрипт генерирует 4-панельный график с помощью matplotlib:
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-slate-900 rounded-lg p-3 border border-slate-600">
            <div className="text-xs text-slate-400 mb-1">Панель 1</div>
            <div className="text-sm text-white">Received Image</div>
            <div className="text-xs text-slate-500">Полученное изображение</div>
          </div>
          <div className="bg-slate-900 rounded-lg p-3 border border-red-500/30">
            <div className="text-xs text-slate-400 mb-1">Панель 2</div>
            <div className="text-sm text-white">Authenticity Map</div>
            <div className="text-xs text-red-400">Красным выделены поддельные блоки</div>
          </div>
          <div className="bg-slate-900 rounded-lg p-3 border border-slate-600">
            <div className="text-xs text-slate-400 mb-1">Панель 3</div>
            <div className="text-sm text-white">Block Error Grid</div>
            <div className="text-xs text-slate-500">Тепловая карта 40×30 блоков</div>
          </div>
          <div className="bg-slate-900 rounded-lg p-3 border border-slate-600">
            <div className="text-xs text-slate-400 mb-1">Панель 4</div>
            <div className="text-sm text-white">Statistics</div>
            <div className="text-xs text-slate-500">BER, статус, параметры</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function UsageTab() {
  return (
    <div className="space-y-8">
      <h2 className="text-2xl font-bold">Руководство по использованию</h2>
      
      {/* Quick Start */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-cyan-400">🚀 Быстрый старт</h3>
        <div className="space-y-4">
          <Step num={1} title="Прошейте ESP32-CAM">
            <p>Откройте <code className="bg-slate-700 px-1 rounded">esp32_watermark/esp32_watermark.ino</code> в Arduino IDE</p>
            <p>Укажите WiFi SSID/пароль, выберите плату AI Thinker ESP32-CAM, загрузите</p>
          </Step>
          <Step num={2} title="Установите Python зависимости">
            <code className="block bg-slate-900 p-3 rounded text-sm text-green-400">pip install numpy opencv-python requests matplotlib</code>
          </Step>
          <Step num={3} title="Запустите верификацию">
            <code className="block bg-slate-900 p-3 rounded text-sm text-green-400">python verify_watermark.py --url http://ESP32_IP/capture</code>
          </Step>
        </div>
      </div>

      {/* Commands */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-green-400">Команды</h3>
        <div className="space-y-3">
          <CommandBlock
            cmd="python verify_watermark.py --url http://192.168.1.100/capture"
            desc="Захват и верификация с ESP32-CAM"
          />
          <CommandBlock
            cmd="python verify_watermark.py --file image.jpg --output result.png"
            desc="Верификация локального файла"
          />
          <CommandBlock
            cmd="python verify_watermark.py --url http://192.168.1.100/capture --json-output results.json"
            desc="Сохранение результатов в JSON"
          />
          <CommandBlock
            cmd="python verify_watermark.py --url http://192.168.1.100/capture --integer-dct"
            desc="Использовать integer DCT (как на ESP32)"
          />
          <CommandBlock
            cmd="python verify_watermark.py --url http://192.168.1.100/capture --no-visual"
            desc="Только текстовый вывод, без графиков"
          />
        </div>
      </div>

      {/* Testing scenarios */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-amber-400">Сценарии тестирования</h3>
        <div className="space-y-4">
          <TestScenario
            title="Тест 1: Подлинное изображение"
            steps={['Захватите изображение с ESP32', 'Сразу верифицируйте его']}
            expected="AUTHENTIC (BER ≈ 0%)"
            color="green"
          />
          <TestScenario
            title="Тест 2: JPEG пересохранение (Q=85)"
            steps={['Захватите изображение', 'Пересохраните в JPEG с quality=85', 'Верифицируйте пересохранённый файл']}
            expected="AUTHENTIC (BER < 5%)"
            color="green"
          />
          <TestScenario
            title="Тест 3: Агрессивное JPEG (Q=40)"
            steps={['Захватите изображение', 'Пересохраните в JPEG с quality=40', 'Верифицируйте']}
            expected="SUSPICIOUS или TAMPERED (BER {'>'} 15%)"
            color="amber"
          />
          <TestScenario
            title="Тест 4: Сплайсинг (замена области)"
            steps={['Захватите изображение', 'Вставьте область из другого изображения', 'Верифицируйте']}
            expected="TAMPERED — красные блоки в области вставки"
            color="red"
          />
        </div>
      </div>

      {/* Hardware setup */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="text-lg font-semibold mb-4 text-purple-400">Подключение ESP32-CAM</h3>
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <h4 className="font-medium text-slate-200 mb-2">Для прошивки (USB-UART):</h4>
            <table className="text-sm w-full">
              <tbody>
                <tr className="border-b border-slate-700"><td className="py-1 text-cyan-400">U0R</td><td className="py-1">→ TX</td></tr>
                <tr className="border-b border-slate-700"><td className="py-1 text-cyan-400">U0T</td><td className="py-1">→ RX</td></tr>
                <tr className="border-b border-slate-700"><td className="py-1 text-cyan-400">GND</td><td className="py-1">→ GND</td></tr>
                <tr><td className="py-1 text-cyan-400">GPIO0</td><td className="py-1">→ GND <span className="text-amber-400">(при прошивке)</span></td></tr>
              </tbody>
            </table>
          </div>
          <div>
            <h4 className="font-medium text-slate-200 mb-2">Настройки Arduino IDE:</h4>
            <ul className="text-sm text-slate-300 space-y-1">
              <li>• Board: <span className="text-cyan-400">AI Thinker ESP32-CAM</span></li>
              <li>• PSRAM: <span className="text-green-400">Enabled</span></li>
              <li>• Flash Mode: <span className="text-cyan-400">QIO</span></li>
              <li>• Flash Freq: <span className="text-cyan-400">80MHz</span></li>
              <li>• Partition: <span className="text-cyan-400">Huge APP (3MB)</span></li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Reusable Components
// ============================================================

function Badge({ children, color }: { children: React.ReactNode; color: string }) {
  const colors: Record<string, string> = {
    cyan: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30',
    blue: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
    purple: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
    green: 'bg-green-500/10 text-green-400 border-green-500/30',
    amber: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
    red: 'bg-red-500/10 text-red-400 border-red-500/30',
  };
  return (
    <span className={`px-3 py-1 rounded-full text-xs font-medium border ${colors[color]}`}>
      {children}
    </span>
  );
}

function FeatureCard({ icon, title, description }: { icon: string; title: string; description: string }) {
  return (
    <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 hover:border-slate-600 transition-colors">
      <div className="text-3xl mb-3">{icon}</div>
      <h3 className="font-semibold text-white mb-2">{title}</h3>
      <p className="text-slate-400 text-sm">{description}</p>
    </div>
  );
}

function ParamRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-center py-2 border-b border-slate-700/50">
      <span className="text-slate-400 text-sm">{label}</span>
      <span className="text-white font-mono text-sm">{value}</span>
    </div>
  );
}

function PipelineStep({ num, title, desc, color }: { num: number; title: string; desc: string; color: string }) {
  const colors: Record<string, string> = {
    cyan: 'border-cyan-500/50 bg-cyan-500/5',
    blue: 'border-blue-500/50 bg-blue-500/5',
    purple: 'border-purple-500/50 bg-purple-500/5',
    green: 'border-green-500/50 bg-green-500/5',
    amber: 'border-amber-500/50 bg-amber-500/5',
    red: 'border-red-500/50 bg-red-500/5',
  };
  return (
    <div className={`border rounded-lg p-3 min-w-[120px] text-center ${colors[color]}`}>
      <div className="text-xs text-slate-500 mb-1">#{num}</div>
      <div className="text-sm font-medium text-white">{title}</div>
      <div className="text-xs text-slate-400 mt-1">{desc}</div>
    </div>
  );
}

function Arrow() {
  return <span className="text-slate-600 text-xl">→</span>;
}

function CodeBlock({ title, code }: { title: string; code: string }) {
  return (
    <div className="bg-slate-900 rounded-lg overflow-hidden">
      <div className="px-3 py-2 bg-slate-800 text-xs text-slate-400 border-b border-slate-700">{title}</div>
      <pre className="p-3 text-xs text-slate-300 overflow-x-auto font-mono">{code}</pre>
    </div>
  );
}

function Endpoint({ method, path, desc }: { method: string; path: string; desc: string }) {
  return (
    <div className="flex items-center gap-3 bg-slate-900 rounded-lg p-3">
      <span className="bg-green-500/20 text-green-400 px-2 py-0.5 rounded text-xs font-mono font-bold">{method}</span>
      <code className="text-cyan-400 text-sm">{path}</code>
      <span className="text-slate-400 text-sm ml-auto">{desc}</span>
    </div>
  );
}

function FunctionCard({ name, desc, details }: { name: string; desc: string; details: string }) {
  return (
    <div className="bg-slate-900 rounded-lg p-4 border border-slate-700">
      <code className="text-cyan-400 text-sm font-bold">{name}</code>
      <p className="text-slate-300 text-sm mt-1">{desc}</p>
      <p className="text-slate-500 text-xs mt-2">{details}</p>
    </div>
  );
}

function Step({ num, title, children }: { num: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4">
      <div className="flex-shrink-0 w-8 h-8 bg-cyan-500/20 border border-cyan-500/30 rounded-full flex items-center justify-center text-cyan-400 font-bold text-sm">
        {num}
      </div>
      <div>
        <h4 className="font-medium text-white">{title}</h4>
        <div className="text-slate-400 text-sm mt-1">{children}</div>
      </div>
    </div>
  );
}

function CommandBlock({ cmd, desc }: { cmd: string; desc: string }) {
  return (
    <div className="bg-slate-900 rounded-lg p-3 border border-slate-700">
      <code className="text-green-400 text-sm font-mono">{cmd}</code>
      <p className="text-slate-500 text-xs mt-1">{desc}</p>
    </div>
  );
}

function TestScenario({ title, steps, expected, color }: { title: string; steps: string[]; expected: string; color: string }) {
  const colors: Record<string, string> = {
    green: 'border-green-500/30',
    amber: 'border-amber-500/30',
    red: 'border-red-500/30',
  };
  return (
    <div className={`bg-slate-900 rounded-lg p-4 border ${colors[color]}`}>
      <h4 className="font-medium text-white mb-2">{title}</h4>
      <ol className="text-slate-400 text-sm space-y-1 list-decimal list-inside">
        {steps.map((s, i) => <li key={i}>{s}</li>)}
      </ol>
      <p className="text-slate-300 text-sm mt-2">
        <span className="text-slate-500">Ожидаемый результат: </span>
        <span className={color === 'green' ? 'text-green-400' : color === 'amber' ? 'text-amber-400' : 'text-red-400'}>
          {expected}
        </span>
      </p>
    </div>
  );
}
