(() => {
    'use strict';

    const SETTINGS_KEY = 'cs_field_sync_v1';
    const PRODUCT_CATALOG_KEY = 'cs_field_product_catalog_v1';
    const PRODUCT_PENDING_KEY = 'cs_field_product_pending_v1';
    const SCENARIO_KEY = 'cs_spray_scenario_v1';
    const DRAFT_KEY = 'cs_application_draft_v1';
    const UNITS = ['ml', 'L', 'g', 'kg', 'pcs'];
    const CATEGORIES = ['Pupuk', 'Insektisida', 'Fungisida', 'Herbisida', 'Lainnya'];
    const $ = (selector) => document.querySelector(selector);
    const escapeHtml = (value) => String(value == null ? '' : value)
        .replace(/[&<>"']/g, (char) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[char]);
    const numberValue = (value) => {
        const normalized = String(value == null ? '' : value).trim().replace(',', '.');
        if (!normalized) return 0;
        const result = Number(normalized);
        return Number.isFinite(result) && result > 0 ? result : 0;
    };
    const formatNumber = (value, digits = 2) => Number(value).toLocaleString('id-ID', {
        maximumFractionDigits: digits
    });
    const formatRupiah = (value) => `Rp ${Math.round(value).toLocaleString('id-ID')}`;
    const formatRupiahPrecise = (value) => `Rp ${Number(value).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`;

    let products = [];
    let toastTimer = null;
    let lastScenario = null;

    function showToast(message) {
        const toast = $('#calculatorToast');
        toast.textContent = message;
        toast.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { toast.hidden = true; }, 4000);
    }

    function setCatalogStatus(message, kind = '') {
        const status = $('#catalogStatus');
        status.textContent = message;
        status.className = `status${kind ? ` ${kind}` : ''}`;
    }

    function loadSettings() {
        try {
            return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
        } catch (error) {
            console.error('Pengaturan sinkron tidak dapat dibaca:', error);
            return {};
        }
    }

    function loadCatalog() {
        try {
            const parsed = JSON.parse(localStorage.getItem(PRODUCT_CATALOG_KEY) || '[]');
            if (!Array.isArray(parsed)) throw new Error('Format katalog produk tidak valid.');
            const catalog = parsed.filter((product) => product && typeof product.name === 'string' && product.name.trim())
                .map((product) => ({
                    name: product.name.trim(),
                    category: CATEGORIES.includes(product.category) ? product.category : 'Pupuk',
                    unit: UNITS.includes(product.unit) ? product.unit : 'ml',
                    packageSize: numberValue(product.packageSize),
                    packagePrice: numberValue(product.packagePrice),
                    active: product.active !== false
                }));
            const pending = JSON.parse(localStorage.getItem(PRODUCT_PENDING_KEY) || '[]');
            if (!Array.isArray(pending)) throw new Error('Format perubahan Master Produk tertunda tidak valid.');
            const knownNames = new Set(catalog.map((product) => product.name.toLocaleLowerCase('id')));
            pending.forEach((product) => {
                if (!product || typeof product.name !== 'string' || !product.name.trim()
                    || product.active === false || knownNames.has(product.name.trim().toLocaleLowerCase('id'))) return;
                knownNames.add(product.name.trim().toLocaleLowerCase('id'));
                catalog.push({
                    name: product.name.trim(),
                    category: CATEGORIES.includes(product.category) ? product.category : 'Pupuk',
                    unit: UNITS.includes(product.unit) ? product.unit : 'ml',
                    packageSize: numberValue(product.packageSize),
                    packagePrice: numberValue(product.packagePrice),
                    active: true
                });
            });
            return catalog;
        } catch (error) {
            console.error('Master Produk lokal tidak dapat dibaca:', error);
            setCatalogStatus(`Master Produk lokal tidak dapat dibaca: ${error.message}`, 'error');
            return [];
        }
    }

    function loadScenario() {
        try {
            const parsed = JSON.parse(localStorage.getItem(SCENARIO_KEY) || 'null');
            return parsed && typeof parsed === 'object' ? parsed : null;
        } catch (error) {
            console.error('Skenario lokal tidak dapat dibaca:', error);
            return null;
        }
    }

    function saveScenario() {
        try {
            const scenario = {
                label: $('#scenarioLabel').value,
                plantCount: $('#plantCount').value,
                waterMode: $('#waterMode').value,
                waterPerPlantMl: $('#waterPerPlantMl').value,
                totalWaterL: $('#totalWaterL').value,
                tankSizeL: $('#tankSizeL').value,
                tankCount: $('#tankCount').value,
                items: [...$('#calculatorProductRows').children].map(readProductRow)
            };
            localStorage.setItem(SCENARIO_KEY, JSON.stringify(scenario));
        } catch (error) {
            console.error('Skenario tidak dapat disimpan lokal:', error);
            setCatalogStatus(`Skenario gagal disimpan di perangkat: ${error.message}`, 'error');
        }
    }

    function renderCatalog() {
        $('#calculatorProductCatalog').innerHTML = products
            .filter((product) => product.active)
            .map((product) => `<option value="${escapeHtml(product.name)}"></option>`)
            .join('');
        const count = products.filter((product) => product.active).length;
        setCatalogStatus(count
            ? `${count} produk dari Master Produk tersimpan di perangkat. Harga akan digunakan bila ukuran dan harga kemasan tersedia.`
            : 'Master Produk belum ada di perangkat. Ketik nama produk dan isi ukuran/harga kemasan, atau sinkronkan dari Catat Aplikasi.');
    }

    function renderProductRow(item = {}) {
        const row = document.createElement('article');
        row.className = 'product-row calculator-product-row';
        row.innerHTML = `
            <label class="product-name-field">Nama produk (ketik untuk mencari)
                <input class="calc-product-name" list="calculatorProductCatalog" maxlength="100" placeholder="Ketik nama untuk melihat saran" value="${escapeHtml(item.name || '')}">
            </label>
            <label>Kategori
                <select class="calc-product-category">${CATEGORIES.map((category) => `<option value="${category}"${category === (item.category || 'Pupuk') ? ' selected' : ''}>${category}</option>`).join('')}</select>
            </label>
            <label>Satuan dosis/produk
                <select class="calc-product-unit">${UNITS.map((unit) => `<option value="${unit}"${unit === (item.unit || 'ml') ? ' selected' : ''}>${unit}</option>`).join('')}</select>
            </label>
            <button type="button" class="remove-row danger" aria-label="Hapus produk">×</button>
            <div class="dose-fields">
                <label>Dosis produk (sesuai label)
                    <input class="calc-dose" type="number" min="0" step="any" inputmode="decimal" placeholder="Contoh: 8" value="${escapeHtml(item.dose || '')}">
                </label>
                <label>Dosis tersebut untuk air (L)
                    <input class="calc-basis-l" type="number" min="0" step="any" inputmode="decimal" value="${escapeHtml(item.basisL || '16')}">
                </label>
                <label>Isi kemasan (${escapeHtml(item.unit || 'ml')})
                    <input class="calc-package-size" type="number" min="0" step="any" inputmode="decimal" placeholder="Contoh: 500" value="${escapeHtml(item.packageSize || '')}">
                </label>
                <label>Harga kemasan (Rp)
                    <input class="calc-package-price" type="number" min="0" step="1" inputmode="numeric" placeholder="Contoh: 68000" value="${escapeHtml(item.packagePrice || '')}">
                </label>
                <div class="calc-product-result" aria-live="polite">Masukkan dosis untuk menghitung kebutuhan produk.</div>
            </div>`;
        $('#calculatorProductRows').appendChild(row);
        row.querySelector('.calc-product-name').addEventListener('change', () => applyProductDefaults(row));
        row.addEventListener('input', () => recalculate());
        row.addEventListener('change', () => recalculate());
        row.querySelector('.remove-row').addEventListener('click', () => {
            row.remove();
            if (!$('#calculatorProductRows').children.length) renderProductRow();
            recalculate();
        });
        return row;
    }

    function readProductRow(row) {
        return {
            name: row.querySelector('.calc-product-name').value.trim(),
            category: row.querySelector('.calc-product-category').value,
            unit: row.querySelector('.calc-product-unit').value,
            dose: row.querySelector('.calc-dose').value,
            basisL: row.querySelector('.calc-basis-l').value,
            packageSize: row.querySelector('.calc-package-size').value,
            packagePrice: row.querySelector('.calc-package-price').value
        };
    }

    function applyProductDefaults(row) {
        const input = row.querySelector('.calc-product-name');
        const key = input.value.trim().toLocaleLowerCase('id');
        const product = products.find((candidate) => candidate.active && candidate.name.toLocaleLowerCase('id') === key);
        if (!product) {
            recalculate();
            return;
        }
        input.value = product.name;
        row.querySelector('.calc-product-category').value = product.category;
        row.querySelector('.calc-product-unit').value = product.unit;
        row.querySelector('.calc-package-size').value = product.packageSize || '';
        row.querySelector('.calc-package-price').value = product.packagePrice || '';
        recalculate();
    }

    function getWaterPlan() {
        const mode = $('#waterMode').value;
        const plantCount = numberValue($('#plantCount').value);
        if (mode === 'perPlant') {
            const waterPerPlantMl = numberValue($('#waterPerPlantMl').value);
            return {
                mode,
                waterPerPlantMl,
                totalWaterL: plantCount > 0 && waterPerPlantMl > 0
                    ? plantCount * waterPerPlantMl / 1000
                    : 0,
                tankSizeL: 0,
                tankCount: 0
            };
        }
        if (mode === 'tanks') {
            const tankSizeL = numberValue($('#tankSizeL').value);
            const tankCount = numberValue($('#tankCount').value);
            return { mode, waterPerPlantMl: 0, totalWaterL: tankSizeL * tankCount, tankSizeL, tankCount };
        }
        return {
            mode: 'total',
            waterPerPlantMl: 0,
            totalWaterL: numberValue($('#totalWaterL').value),
            tankSizeL: numberValue($('#tankSizeL').value),
            tankCount: 0
        };
    }

    function updateWaterFields() {
        const mode = $('#waterMode').value;
        $('#waterPerPlantField').hidden = mode !== 'perPlant';
        $('#totalWaterField').hidden = mode !== 'total';
        $('#tankSizeField').hidden = mode !== 'tanks';
        $('#tankCountField').hidden = mode !== 'tanks';
    }

    function calculateProduct(row, waterL) {
        const item = readProductRow(row);
        const dose = numberValue(item.dose);
        const basisL = numberValue(item.basisL);
        const packageSize = numberValue(item.packageSize);
        const packagePrice = numberValue(item.packagePrice);
        const quantity = dose > 0 && basisL > 0 && waterL > 0
            ? Number((dose * waterL / basisL).toFixed(6))
            : 0;
        const hasPrice = packageSize > 0 && packagePrice > 0;
        const cost = quantity > 0 && hasPrice ? Math.round(quantity / packageSize * packagePrice) : null;
        const result = row.querySelector('.calc-product-result');
        if (!item.name && !dose) {
            result.textContent = 'Masukkan dosis pada label produk dan volume air acuan dosisnya.';
        } else if (quantity > 0) {
            result.textContent = `${formatNumber(dose)} ${item.unit} / ${formatNumber(basisL)} L → ${formatNumber(quantity)} ${item.unit} total${cost == null ? ' · harga kemasan belum lengkap' : ` · ${formatRupiah(cost)}`}`;
        } else {
            result.textContent = 'Lengkapi dosis dan volume air acuan pada produk, serta total air di bagian 1.';
        }
        return { ...item, quantity, cost, hasPrice };
    }

    function recalculate() {
        updateWaterFields();
        const plantCount = numberValue($('#plantCount').value);
        const water = getWaterPlan();
        const rows = [...$('#calculatorProductRows').children];
        const calculatedItems = rows.map((row) => calculateProduct(row, water.totalWaterL));
        const filledItems = calculatedItems.filter((item) => item.name || item.dose);
        const validItems = filledItems.filter((item) => item.name && item.quantity > 0);
        const hasMissingPrice = validItems.some((item) => !item.hasPrice);
        const totalCost = validItems.reduce((sum, item) => sum + (item.cost || 0), 0);
        const completeCost = validItems.length > 0 && validItems.length === filledItems.length && !hasMissingPrice;
        const costPerLiter = completeCost && water.totalWaterL > 0 ? totalCost / water.totalWaterL : null;
        const costPerPlant = completeCost && plantCount > 0 ? totalCost / plantCount : null;
        lastScenario = {
            label: $('#scenarioLabel').value.trim(),
            plantCount: plantCount || null,
            water,
            items: calculatedItems,
            validItems,
            totalCost: completeCost ? totalCost : null,
            costPerLiter,
            costPerPlant,
            hasMissingPrice,
            completeCost
        };
        renderResults(lastScenario);
        saveScenario();
    }

    function renderResults(scenario) {
        const container = $('#scenarioResults');
        if (!scenario.water.totalWaterL) {
            container.innerHTML = '<p><strong>Total air skenario belum diisi.</strong> Isi di bagian 1 di atas. Contoh: pilih "Total air langsung", lalu masukkan 200 L. Kolom "Dosis tersebut untuk air (L)" pada produk hanya acuan dosis, bukan total air.</p>';
            $('#priceStatus').textContent = 'Lengkapi air';
            return;
        }
        const productRows = scenario.items.filter((item) => item.name || item.dose).map((item) =>
            `<tr><td>${escapeHtml(item.name || 'Produk belum dipilih')}</td><td>${item.quantity > 0 ? `${formatNumber(item.quantity)} ${escapeHtml(item.unit)}` : '—'}</td><td>${item.cost == null ? 'Harga belum lengkap' : formatRupiah(item.cost)}</td></tr>`
        ).join('');
        const tankText = scenario.water.tankSizeL > 0
            ? `<div class="total-chip"><strong>${formatNumber(scenario.water.totalWaterL / scenario.water.tankSizeL)}</strong> tangki setara ${formatNumber(scenario.water.tankSizeL)} L</div>`
            : '';
        const chips = [
            `<div class="total-chip"><strong>${formatNumber(scenario.water.totalWaterL)} L</strong> total air</div>`,
            scenario.plantCount ? `<div class="total-chip"><strong>${formatNumber(scenario.plantCount, 0)}</strong> tanaman</div>` : '',
            scenario.totalCost != null ? `<div class="total-chip"><strong>${formatRupiah(scenario.totalCost)}</strong> biaya produk total</div>` : '',
            scenario.costPerLiter != null ? `<div class="total-chip"><strong>${formatRupiahPrecise(scenario.costPerLiter)}</strong> biaya produk/liter</div>` : '',
            scenario.costPerPlant != null ? `<div class="total-chip"><strong>${formatRupiahPrecise(scenario.costPerPlant)}</strong> biaya produk/tanaman</div>` : '',
            tankText
        ].filter(Boolean).join('');
        container.innerHTML = `
            ${scenario.label ? `<strong>${escapeHtml(scenario.label)}</strong><br>` : ''}
            <div class="summary-totals">${chips}</div>
            <div class="table-wrap"><table class="scenario-table"><thead><tr><th>Produk</th><th>Perkiraan kebutuhan</th><th>Estimasi biaya</th></tr></thead><tbody>${productRows || '<tr><td colspan="3">Tambahkan dosis produk untuk menghitung kebutuhan.</td></tr>'}</tbody></table></div>
            ${scenario.hasMissingPrice ? '<p class="status">Sebagian produk belum memiliki ukuran dan harga kemasan; total biaya belum lengkap.</p>' : ''}
        `;
        $('#priceStatus').textContent = scenario.totalCost == null ? 'Biaya belum lengkap' : 'Estimasi saja';
    }

    function getReadyDraft() {
        if (!lastScenario || lastScenario.water.totalWaterL <= 0) {
            throw new Error('Lengkapi kebutuhan air terlebih dahulu.');
        }
        if (!lastScenario.validItems.length || lastScenario.items.some((item) => (item.name || item.dose) && (!item.name || item.quantity <= 0))) {
            throw new Error('Lengkapi nama, dosis, dan basis air untuk setiap produk.');
        }
        const items = lastScenario.validItems.map((item) => ({
            name: item.name,
            quantity: item.quantity,
            unit: item.unit,
            category: item.category,
            dose: numberValue(item.dose),
            basisL: numberValue(item.basisL),
            packageSize: numberValue(item.packageSize) || null,
            packagePrice: numberValue(item.packagePrice) || null,
            cost: item.cost,
            plannedQuantity: item.quantity,
            plannedCost: item.cost
        }));
        return {
            source: 'Kalkulator Spray',
            method: 'spray',
            plantCount: lastScenario.plantCount,
            waterL: Number(lastScenario.water.totalWaterL.toFixed(6)),
            items,
            estimate: {
                source: 'spray-calculator',
                scenarioLabel: lastScenario.label,
                waterMode: lastScenario.water.mode,
                waterPerPlantMl: lastScenario.water.waterPerPlantMl || null,
                waterTotalL: Number(lastScenario.water.totalWaterL.toFixed(6)),
                tankSizeL: lastScenario.water.tankSizeL || null,
                tankCount: lastScenario.water.tankCount || null,
                plantCount: lastScenario.plantCount,
                totalCost: lastScenario.totalCost,
                costPerLiter: lastScenario.costPerLiter,
                costPerPlant: lastScenario.costPerPlant,
                items: items.map((item) => ({
                    name: item.name,
                    quantity: item.plannedQuantity,
                    unit: item.unit,
                    category: item.category,
                    dose: item.dose,
                    basisL: item.basisL,
                    packageSize: item.packageSize,
                    packagePrice: item.packagePrice,
                    cost: item.plannedCost
                }))
            }
        };
    }

    function csvCell(value) {
        let text = String(value == null ? '' : value);
        if (/^[=+\-@]/.test(text)) text = `'${text}`;
        return `"${text.replace(/"/g, '""')}"`;
    }

    function exportCsv() {
        if (!lastScenario) return;
        const rows = [
            ['Jenis data', 'Nilai'],
            ['Label skenario', lastScenario.label],
            ['Jumlah tanaman', lastScenario.plantCount || ''],
            ['Cara hitung air', lastScenario.water.mode],
            ['Total air (L)', lastScenario.water.totalWaterL],
            ['Estimasi biaya produk (Rp)', lastScenario.totalCost == null ? 'Belum lengkap' : lastScenario.totalCost],
            ['Estimasi biaya produk per liter (Rp/L)', lastScenario.costPerLiter == null ? '' : lastScenario.costPerLiter],
            ['Estimasi biaya produk per tanaman (Rp/tanaman)', lastScenario.costPerPlant == null ? '' : lastScenario.costPerPlant],
            [],
            ['Produk', 'Kategori', 'Dosis', 'Basis air (L)', 'Perkiraan kebutuhan', 'Satuan', 'Ukuran kemasan', 'Harga kemasan (Rp)', 'Estimasi biaya (Rp)']
        ];
        lastScenario.items.filter((item) => item.name || item.dose).forEach((item) => {
            rows.push([item.name, item.category, item.dose, item.basisL, item.quantity || '', item.unit, item.packageSize || '', item.packagePrice || '', item.cost == null ? '' : item.cost]);
        });
        const blob = new Blob(['\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `skenario-spray-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    }

    async function saveImage() {
        if (!lastScenario || !lastScenario.water.totalWaterL) {
            showToast('Isi kebutuhan air dan dosis sebelum membuat gambar.');
            return;
        }
        if (typeof window.html2canvas !== 'function') {
            showToast('Fitur gambar belum tersedia. Muat ulang saat koneksi internet tersedia.');
            return;
        }
        const capture = $('#scenarioCapture');
        capture.innerHTML = `<h2>KALKULATOR SPRAY — ESTIMASI</h2><p>${lastScenario.label ? `<strong>Skenario:</strong> ${escapeHtml(lastScenario.label)}<br>` : ''}<strong>Total air:</strong> ${formatNumber(lastScenario.water.totalWaterL)} L<br><strong>Tanaman:</strong> ${lastScenario.plantCount ? formatNumber(lastScenario.plantCount, 0) : 'Tidak diisi'}</p>${$('#scenarioResults').innerHTML}<p>Estimasi berdasarkan dosis dan harga yang dimasukkan. Bukan catatan pemakaian aktual.</p>`;
        try {
            const canvas = await window.html2canvas(capture, { backgroundColor: '#ffffff', scale: 2 });
            const link = document.createElement('a');
            link.download = 'skenario-spray.png';
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (error) {
            console.error('Gambar skenario gagal dibuat:', error);
            showToast(`Gagal membuat gambar: ${error.message}`);
        }
    }

    async function refreshCatalog() {
        const settings = loadSettings();
        if (!settings.url || !settings.pin) {
            setCatalogStatus('URL/PIN belum diatur. Buka Catat Aplikasi untuk mengatur sinkronisasi; katalog lokal tetap dapat dipakai.', 'error');
            return;
        }
        if (!navigator.onLine) {
            setCatalogStatus('Offline. Menggunakan Master Produk dan harga terakhir yang tersimpan di perangkat.', 'error');
            return;
        }
        $('#syncCatalogBtn').disabled = true;
        setCatalogStatus('Memperbarui Master Produk dari Google Sheets...');
        try {
            const response = await fetch(settings.url, {
                method: 'POST',
                body: JSON.stringify({ pin: settings.pin, since: Date.now(), records: [], products: [] })
            });
            if (!response.ok) throw new Error(`Server membalas HTTP ${response.status}.`);
            const result = await response.json();
            if (!result || result.ok !== true || !Array.isArray(result.products)) {
                throw new Error(result && result.error ? result.error : 'Respons Master Produk tidak valid.');
            }
            products = result.products.filter((product) => product && typeof product.name === 'string')
                .map((product) => ({
                    name: product.name.trim(),
                    category: CATEGORIES.includes(product.category) ? product.category : 'Pupuk',
                    unit: UNITS.includes(product.unit) ? product.unit : 'ml',
                    packageSize: numberValue(product.packageSize),
                    packagePrice: numberValue(product.packagePrice),
                    active: product.active !== false
                }));
            localStorage.setItem(PRODUCT_CATALOG_KEY, JSON.stringify(products));
            renderCatalog();
            recalculate();
            setCatalogStatus(`Master Produk diperbarui dari Sheet (${products.filter((product) => product.active).length} produk).`);
        } catch (error) {
            console.error('Master Produk gagal disinkronkan:', error);
            setCatalogStatus(`Gagal memperbarui Master Produk: ${error.message}. Data lokal tetap tersedia.`, 'error');
        } finally {
            $('#syncCatalogBtn').disabled = false;
        }
    }

    function restoreScenario(scenario) {
        if (!scenario) return;
        $('#scenarioLabel').value = scenario.label || '';
        $('#plantCount').value = scenario.plantCount || '';
        $('#waterMode').value = ['perPlant', 'total', 'tanks'].includes(scenario.waterMode) ? scenario.waterMode : 'perPlant';
        $('#waterPerPlantMl').value = scenario.waterPerPlantMl || '';
        $('#totalWaterL').value = scenario.totalWaterL || '';
        $('#tankSizeL').value = scenario.tankSizeL || '16';
        $('#tankCount').value = scenario.tankCount || '';
        $('#calculatorProductRows').replaceChildren();
        (Array.isArray(scenario.items) ? scenario.items : []).forEach((item) => renderProductRow(item));
    }

    function initialize() {
        if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
            navigator.serviceWorker.register('./sw.js').catch((error) => {
                console.error('Service worker gagal didaftarkan:', error);
            });
        }
        products = loadCatalog();
        renderCatalog();
        const settings = loadSettings();
        $('#scriptUrl').value = settings.url || '';
        $('#scriptPin').value = settings.pin || '';
        restoreScenario(loadScenario());
        if (!$('#calculatorProductRows').children.length) renderProductRow();

        ['scenarioLabel', 'plantCount', 'waterMode', 'waterPerPlantMl', 'totalWaterL', 'tankSizeL', 'tankCount'].forEach((id) => {
            $(`#${id}`).addEventListener('input', recalculate);
            $(`#${id}`).addEventListener('change', recalculate);
        });
        $('#addCalculatorProductBtn').addEventListener('click', () => {
            renderProductRow();
            recalculate();
        });
        $('#syncCatalogBtn').addEventListener('click', refreshCatalog);
        $('#saveSettingsBtn').addEventListener('click', () => {
            try {
                localStorage.setItem(SETTINGS_KEY, JSON.stringify({
                    url: $('#scriptUrl').value.trim(),
                    pin: $('#scriptPin').value
                }));
                setCatalogStatus('Pengaturan sinkron disimpan di perangkat ini. Perbarui Master Produk untuk mengambil harga terbaru.');
            } catch (error) {
                console.error('Pengaturan sinkron gagal disimpan:', error);
                setCatalogStatus(`Gagal menyimpan pengaturan: ${error.message}`, 'error');
            }
        });
        $('#imageScenarioBtn').addEventListener('click', saveImage);
        $('#csvScenarioBtn').addEventListener('click', exportCsv);
        $('#sendScenarioBtn').addEventListener('click', () => {
            try {
                localStorage.setItem(DRAFT_KEY, JSON.stringify(getReadyDraft()));
                window.location.href = './spray.html';
            } catch (error) {
                showToast(error.message);
            }
        });
        if (settings.url && settings.pin && navigator.onLine) refreshCatalog();
        recalculate();
    }

    initialize();
})();
