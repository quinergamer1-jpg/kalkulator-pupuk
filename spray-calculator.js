(() => {
    'use strict';

    const SETTINGS_KEY = 'cs_field_sync_v1';
    const PRODUCT_CATALOG_KEY = 'cs_field_product_catalog_v1';
    const PRODUCT_PENDING_KEY = 'cs_field_product_pending_v1';
    const SCENARIO_KEY = 'cs_spray_scenario_v1';
    const DRAFT_KEY = 'cs_application_draft_v1';
    const CALIBRATION_KEY = 'cs_spray_calibrations_v1';
    const UNITS = ['ml', 'L', 'g', 'kg', 'pcs'];
    const CATEGORIES = ['Pupuk', 'Insektisida', 'Fungisida', 'Herbisida', 'Lainnya'];
    const NUTRIENTS = ['N', 'P2O5', 'K2O', 'Ca', 'Mg', 'S', 'Fe', 'Mn', 'Zn', 'Cu', 'B', 'Mo'];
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
    let lastCalibration = null;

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
                    nutrients: product.nutrients && typeof product.nutrients === 'object' ? product.nutrients : {},
                    density: numberValue(product.density),
                    activeIngredient: String(product.activeIngredient || ''),
                    activeIngredientContent: numberValue(product.activeIngredientContent),
                    activeIngredientUnit: String(product.activeIngredientUnit || ''),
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
                    nutrients: product.nutrients && typeof product.nutrients === 'object' ? product.nutrients : {},
                    density: numberValue(product.density),
                    activeIngredient: String(product.activeIngredient || ''),
                    activeIngredientContent: numberValue(product.activeIngredientContent),
                    activeIngredientUnit: String(product.activeIngredientUnit || ''),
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
                doseMode: $('#doseMode').value,
                applicationAreaHa: $('#applicationAreaHa').value,
                waterPerPlantMl: '',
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
        const legacyDose = numberValue(item.dose);
        const legacyBasis = numberValue(item.basisL) || 1;
        const dosePerLiter = item.dosePerLiter != null
            ? numberValue(item.dosePerLiter)
            : legacyDose / legacyBasis;
        const row = document.createElement('article');
        row.className = 'product-row calculator-product-row';
        row.innerHTML = `
            <label class="product-name-field">Produk
                <input class="calc-product-name" list="calculatorProductCatalog" maxlength="100" placeholder="Pilih master atau ketik nama produk" value="${escapeHtml(item.name || '')}">
            </label>
            <div class="product-master-status" role="status"></div>
            <label>Kategori
                <select class="calc-product-category">${CATEGORIES.map((category) => `<option value="${category}"${category === (item.category || 'Pupuk') ? ' selected' : ''}>${category}</option>`).join('')}</select>
            </label>
            <label>Satuan dosis/produk
                <select class="calc-product-unit">${UNITS.map((unit) => `<option value="${unit}"${unit === (item.unit || 'ml') ? ' selected' : ''}>${unit}</option>`).join('')}</select>
            </label>
            <button type="button" class="remove-row danger" aria-label="Hapus produk">×</button>
            <div class="dose-fields">
                <label>Dosis produk (<span class="dose-unit-label">${escapeHtml(item.unit || 'ml')}/L</span>)
                    <input class="calc-dose-per-liter" type="number" min="0" step="any" inputmode="decimal" placeholder="Contoh: 0,5" value="${escapeHtml(dosePerLiter || '')}">
                </label>
                <label>Isi kemasan (<span class="package-unit-label">${escapeHtml(item.unit || 'ml')}</span>)
                    <input class="calc-package-size" type="number" min="0" step="any" inputmode="decimal" placeholder="Contoh: 500" value="${escapeHtml(item.packageSize || '')}">
                    <small class="number-preview package-size-preview"></small>
                </label>
                <label>Harga kemasan (Rp)
                    <input class="calc-package-price" type="number" min="0" step="1" inputmode="numeric" placeholder="Contoh: 68000" value="${escapeHtml(item.packagePrice || '')}">
                    <small class="number-preview package-price-preview"></small>
                </label>
                <details class="nutrient-details" ${(item.category || 'Pupuk') === 'Pupuk' ? '' : 'hidden'}>
                    <summary>Isi analisis unsur hara (%)</summary>
                    <p class="hint">Masukkan nilai % b/b dari label. Produk cair perlu densitas dari label/lembar teknis agar massa haranya dapat dihitung.</p>
                    <label>Densitas (g/ml, untuk produk cair)
                        <input class="calc-density" type="number" min="0" step="any" inputmode="decimal" value="${escapeHtml(item.density || '')}">
                    </label>
                    <div class="nutrient-grid">${NUTRIENTS.map((nutrient) => `<label>${nutrient}<input class="nutrient-value" data-nutrient="${nutrient}" type="number" min="0" max="100" step="any" inputmode="decimal" value="${escapeHtml(item.nutrients && item.nutrients[nutrient] != null ? item.nutrients[nutrient] : '')}"></label>`).join('')}</div>
                </details>
                <details class="active-details" ${(item.category || 'Pupuk') !== 'Pupuk' ? '' : 'hidden'}>
                    <summary>Bahan aktif pestisida (jika tercantum pada label)</summary>
                    <label>Nama bahan aktif<input class="calc-active-ingredient" maxlength="160" value="${escapeHtml(item.activeIngredient || '')}"></label>
                    <div class="nutrient-grid">
                        <label>Kadar<input class="calc-active-content" type="number" min="0" step="any" inputmode="decimal" value="${escapeHtml(item.activeIngredientContent || '')}"></label>
                        <label>Satuan kadar<select class="calc-active-unit"><option value=""${!item.activeIngredientUnit ? ' selected' : ''}>Pilih</option>${['%', 'g/L', 'g/kg', 'mg/L', 'mg/kg'].map((unit) => `<option value="${unit}"${item.activeIngredientUnit === unit ? ' selected' : ''}>${unit}</option>`).join('')}</select></label>
                    </div>
                </details>
                <div class="calc-product-result" aria-live="polite">Masukkan dosis untuk menghitung kebutuhan produk.</div>
            </div>`;
        $('#calculatorProductRows').appendChild(row);
        updateProductUnitLabels(row);
        updateProductInputPreviews(row);
        row.querySelector('.calc-product-name').addEventListener('change', () => applyProductDefaults(row));
        row.querySelector('.calc-product-unit').addEventListener('change', () => updateProductUnitLabels(row));
        row.querySelector('.calc-product-category').addEventListener('change', () => {
            row.querySelector('.nutrient-details').hidden = row.querySelector('.calc-product-category').value !== 'Pupuk';
            row.querySelector('.active-details').hidden = row.querySelector('.calc-product-category').value === 'Pupuk';
        });
        updateProductMasterStatus(row);
        row.addEventListener('input', () => recalculate());
        row.addEventListener('change', () => recalculate());
        row.querySelector('.remove-row').addEventListener('click', () => {
            row.remove();
            if (!$('#calculatorProductRows').children.length) renderProductRow();
            recalculate();
        });
        return row;
    }

    function updateProductUnitLabels(row) {
        const unit = row.querySelector('.calc-product-unit').value;
        row.querySelector('.dose-unit-label').textContent = `${unit}/${$('#doseMode').value === 'perHa' ? 'ha' : 'L'}`;
        row.querySelector('.package-unit-label').textContent = unit;
    }

    function updateProductInputPreviews(row) {
        const size = numberValue(row.querySelector('.calc-package-size').value);
        const price = numberValue(row.querySelector('.calc-package-price').value);
        row.querySelector('.package-size-preview').textContent = size > 0 ? `Isi: ${formatNumber(size)} ${row.querySelector('.calc-product-unit').value}` : 'Isi kemasan produk';
        row.querySelector('.package-price-preview').textContent = price > 0 ? `Harga: ${formatRupiah(price)} / kemasan` : 'Contoh: Rp 25.000';
    }

    function readProductRow(row) {
        return {
            name: row.querySelector('.calc-product-name').value.trim(),
            category: row.querySelector('.calc-product-category').value,
            unit: row.querySelector('.calc-product-unit').value,
            dosePerLiter: row.querySelector('.calc-dose-per-liter').value,
            dose: row.querySelector('.calc-dose-per-liter').value,
            basisL: '1',
            packageSize: row.querySelector('.calc-package-size').value,
            packagePrice: row.querySelector('.calc-package-price').value,
            nutrients: Object.fromEntries([...row.querySelectorAll('.nutrient-value')]
                .map((field) => [field.dataset.nutrient, numberValue(field.value)])
                .filter(([, value]) => value > 0)),
            density: numberValue(row.querySelector('.calc-density').value),
            activeIngredient: row.querySelector('.calc-active-ingredient').value.trim(),
            activeIngredientContent: numberValue(row.querySelector('.calc-active-content').value),
            activeIngredientUnit: row.querySelector('.calc-active-unit').value
        };
    }

    function applyProductDefaults(row) {
        const input = row.querySelector('.calc-product-name');
        const key = input.value.trim().toLocaleLowerCase('id');
        const product = products.find((candidate) => candidate.active && candidate.name.toLocaleLowerCase('id') === key);
        if (!product) {
            updateProductMasterStatus(row);
            recalculate();
            return;
        }
        input.value = product.name;
        row.querySelector('.calc-product-category').value = product.category;
        row.querySelector('.nutrient-details').hidden = product.category !== 'Pupuk';
        row.querySelector('.active-details').hidden = product.category === 'Pupuk';
        row.querySelector('.calc-product-unit').value = product.unit;
        updateProductUnitLabels(row);
        row.querySelector('.calc-package-size').value = product.packageSize || '';
        row.querySelector('.calc-package-price').value = product.packagePrice || '';
        updateProductInputPreviews(row);
        row.querySelector('.calc-density').value = product.density || '';
        row.querySelector('.calc-active-ingredient').value = product.activeIngredient || '';
        row.querySelector('.calc-active-content').value = product.activeIngredientContent || '';
        row.querySelector('.calc-active-unit').value = product.activeIngredientUnit || '';
        row.querySelectorAll('.nutrient-value').forEach((field) => {
            field.value = product.nutrients && product.nutrients[field.dataset.nutrient] != null ? product.nutrients[field.dataset.nutrient] : '';
        });
        updateProductMasterStatus(row);
        recalculate();
    }

    function updateProductMasterStatus(row) {
        const name = row.querySelector('.calc-product-name').value.trim().toLocaleLowerCase('id');
        const match = products.find((product) => product.active && product.name.toLocaleLowerCase('id') === name);
        const status = row.querySelector('.product-master-status');
        status.textContent = !name ? 'Pilih master atau ketik produk baru' : match ? 'Terdaftar di Master' : 'Belum ada di Master · kebutuhan tetap bisa dihitung';
        status.className = `product-master-status${name ? match ? ' is-registered' : ' is-manual' : ''}`;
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
        $('#totalWaterField').hidden = mode !== 'total';
        $('#tankSizeField').hidden = mode !== 'tanks';
        $('#tankCountField').hidden = mode !== 'tanks';
    }

    function loadCalibrations() {
        try {
            const saved = JSON.parse(localStorage.getItem(CALIBRATION_KEY) || '[]');
            return Array.isArray(saved) ? saved.filter((item) => item && Number(item.waterRateLHa) > 0).slice(0, 20) : [];
        } catch (error) {
            console.error('Catatan kalibrasi tidak dapat dibaca:', error);
            return [];
        }
    }

    function renderCalibrationHistory() {
        const container = $('#calibrationHistory');
        const records = loadCalibrations();
        container.replaceChildren();
        if (!records.length) {
            container.textContent = 'Belum ada catatan uji kalibrasi di perangkat ini.';
            return;
        }
        const title = document.createElement('strong');
        title.textContent = 'Catatan kalibrasi tersimpan di perangkat';
        container.appendChild(title);
        records.slice(0, 5).forEach((record) => {
            const item = document.createElement('p');
            const date = new Date(record.createdAt);
            item.textContent = `${Number.isNaN(date.getTime()) ? '' : date.toLocaleString('id-ID')} · ${formatNumber(record.waterRateLHa)} L/ha${record.targetWaterL > 0 ? ` · target ${formatNumber(record.targetWaterL)} L` : ''}${record.pressure ? ` · tekanan ${record.pressure}` : ''}`;
            container.appendChild(item);
        });
    }

    function calculateCalibration() {
        const areaM2 = numberValue($('#calibrationAreaM2').value);
        const waterL = numberValue($('#calibrationWaterL').value);
        const targetHa = numberValue($('#calibrationTargetHa').value);
        const tankL = numberValue($('#calibrationTankL').value);
        const timeMin = numberValue($('#calibrationTimeMin').value);
        if (areaM2 <= 0 || waterL <= 0) {
            showToast('Isi luas area uji dan volume air yang benar-benar terpakai.');
            return;
        }
        const waterRateLHa = waterL / areaM2 * 10000;
        const targetWaterL = targetHa > 0 ? waterRateLHa * targetHa : null;
        const tankEquivalent = targetWaterL > 0 && tankL > 0 ? targetWaterL / tankL : null;
        const outputRateLMin = timeMin > 0 ? waterL / timeMin : null;
        lastCalibration = {
            createdAt: new Date().toISOString(), areaM2, waterL, targetHa: targetHa || null,
            tankL: tankL || null, timeMin: timeMin || null,
            speedKmh: numberValue($('#calibrationSpeedKmh').value) || null,
            pressure: $('#calibrationPressure').value.trim(),
            waterRateLHa,
            targetWaterL,
            tankEquivalent,
            outputRateLMin
        };
        const lines = [
            `Volume hasil uji: ${formatNumber(waterRateLHa)} L/ha (${formatNumber(waterL)} L pada ${formatNumber(areaM2)} m²).`,
            outputRateLMin ? `Rata-rata keluaran selama uji: ${formatNumber(outputRateLMin)} L/menit.` : '',
            targetWaterL ? `Perkiraan air untuk ${formatNumber(targetHa)} ha: ${formatNumber(targetWaterL)} L.` : 'Isi luas target untuk memperkirakan total air aplikasi.',
            tankEquivalent ? `Setara ${formatNumber(tankEquivalent)} tangki ${formatNumber(tankL)} L (siapkan sekitar ${Math.ceil(tankEquivalent)} pengisian).` : ''
        ].filter(Boolean);
        $('#calibrationResult').textContent = lines.join('\n');
        $('#calibrationResult').hidden = false;
        $('#saveCalibrationBtn').hidden = false;
        $('#saveCalibrationBtn').disabled = false;
        $('#saveCalibrationBtn').textContent = 'Simpan catatan uji';
        $('#applyCalibrationBtn').hidden = !(targetWaterL > 0);
    }

    function saveCalibration() {
        if (!lastCalibration) return;
        try {
            const records = loadCalibrations();
            records.unshift(lastCalibration);
            localStorage.setItem(CALIBRATION_KEY, JSON.stringify(records.slice(0, 20)));
            renderCalibrationHistory();
            $('#saveCalibrationBtn').disabled = true;
            $('#saveCalibrationBtn').textContent = 'Catatan tersimpan';
            showToast('Catatan kalibrasi tersimpan di perangkat.');
        } catch (error) {
            console.error('Catatan kalibrasi gagal disimpan:', error);
            showToast(`Catatan kalibrasi gagal disimpan: ${error.message}`);
        }
    }

    function applyCalibrationWater() {
        if (!lastCalibration || !(lastCalibration.targetWaterL > 0)) return;
        $('#waterMode').value = 'total';
        $('#totalWaterL').value = Number(lastCalibration.targetWaterL.toFixed(3));
        recalculate();
        $('#scenarioTitle').scrollIntoView({ behavior: 'smooth', block: 'start' });
        showToast('Perkiraan total air dari uji kalibrasi sudah dimasukkan. Tinjau angkanya sebelum dipakai.');
    }

    function calculateProduct(row, waterL, doseMode, areaHa, tankSizeL) {
        const item = readProductRow(row);
        const dose = numberValue(item.dosePerLiter);
        const packageSize = numberValue(item.packageSize);
        const packagePrice = numberValue(item.packagePrice);
        const basisValue = doseMode === 'perHa' ? areaHa : waterL;
        const quantity = dose > 0 && basisValue > 0
            ? Number((dose * basisValue).toFixed(6))
            : 0;
        const hasPrice = packageSize > 0 && packagePrice > 0;
        const cost = quantity > 0 && hasPrice ? Math.round(quantity / packageSize * packagePrice) : null;
        const unitPrice = hasPrice ? packagePrice / packageSize : null;
        const result = row.querySelector('.calc-product-result');
        if (!item.name) {
            result.textContent = dose > 0 && quantity > 0
                ? 'Isi nama produk agar hasil dapat diteruskan ke Catat Aktual.'
                : 'Isi nama produk dan dosis per liter sesuai label.';
        } else if (quantity > 0) {
            const formula = doseMode === 'perHa' ? `${formatNumber(dose)} ${item.unit}/ha × ${formatNumber(areaHa)} ha` : `${formatNumber(dose)} ${item.unit}/L × ${formatNumber(waterL)} L`;
            const tankAmount = doseMode === 'perLiter' && tankSizeL > 0 ? ` · ${formatNumber(dose * tankSizeL)} ${item.unit}/tangki` : '';
            result.textContent = `${formula} = ${formatNumber(quantity)} ${item.unit}${tankAmount}${cost == null ? ' · isi/harga kemasan belum lengkap' : ` · ${formatRupiah(cost)} (harga ${formatRupiahPrecise(unitPrice)}/${item.unit})`}`;
        } else {
            result.textContent = doseMode === 'perHa' ? 'Isi dosis per hektare dan luas aplikasi.' : 'Isi dosis per liter dan total air aplikasi.';
        }
        return { ...item, dose, doseBasis: doseMode, areaHa, basisL: doseMode === 'perLiter' ? 1 : null, quantity, cost, hasPrice };
    }

    function recalculate() {
        updateWaterFields();
        const plantCount = numberValue($('#plantCount').value);
        const water = getWaterPlan();
        const rows = [...$('#calculatorProductRows').children];
        const doseMode = $('#doseMode').value;
        const areaHa = numberValue($('#applicationAreaHa').value);
        $('#applicationAreaField').hidden = doseMode !== 'perHa';
        rows.forEach((row) => { updateProductUnitLabels(row); updateProductInputPreviews(row); });
        const calculatedItems = rows.map((row) => calculateProduct(row, water.totalWaterL, doseMode, areaHa, water.tankSizeL));
        const filledItems = calculatedItems.filter((item) => item.name || item.dosePerLiter);
        const validItems = filledItems.filter((item) => item.name && item.quantity > 0);
        const hasMissingPrice = validItems.some((item) => !item.hasPrice);
        const totalCost = validItems.reduce((sum, item) => sum + (item.cost || 0), 0);
        const completeCost = validItems.length > 0 && validItems.length === filledItems.length && !hasMissingPrice;
        const costPerLiter = completeCost && water.totalWaterL > 0 ? totalCost / water.totalWaterL : null;
        const costPerPlant = completeCost && plantCount > 0 ? totalCost / plantCount : null;
        lastScenario = {
            label: $('#scenarioLabel').value.trim(),
            plantCount: plantCount || null,
            areaHa: areaHa || null,
            doseMode,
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
            container.innerHTML = '<p><strong>Total air belum diisi.</strong> Masukkan total air aplikasi atau pilih ukuran tangki dan jumlah pengisian. Setelah itu isi nama produk dan dosis per liter untuk melihat hasil.</p>';
            $('#priceStatus').textContent = 'Lengkapi air';
            return;
        }
        const productRows = scenario.items.filter((item) => item.name || item.dosePerLiter).map((item) => {
            const activeInfo = item.activeIngredient
                ? `<small>Bahan aktif: ${escapeHtml(item.activeIngredient)}${item.activeIngredientContent != null && item.activeIngredientUnit ? ` · ${formatNumber(item.activeIngredientContent)} ${escapeHtml(item.activeIngredientUnit)}` : ''}</small>`
                : '';
            return `<tr><td>${escapeHtml(item.name || 'Produk belum dipilih')}${activeInfo}</td><td>${item.quantity > 0 ? `${formatNumber(item.quantity)} ${escapeHtml(item.unit)}` : '—'}</td><td>${item.cost == null ? 'Harga belum lengkap' : formatRupiah(item.cost)}</td></tr>`;
        }).join('');
        const nutrients = Object.create(null);
        const nutrientIncompleteItems = [];
        scenario.validItems.forEach((item) => {
            const massFactor = item.unit === 'g' ? 1 : item.unit === 'kg' ? 1000 : item.unit === 'ml' && item.density > 0 ? item.density : item.unit === 'L' && item.density > 0 ? item.density * 1000 : 0;
            if (item.category !== 'Pupuk') return;
            if (!massFactor || !Object.keys(item.nutrients || {}).length) {
                nutrientIncompleteItems.push(item.name || 'Produk pupuk');
                return;
            }
            const massG = item.quantity * massFactor;
            Object.entries(item.nutrients || {}).forEach(([name, percent]) => {
                const value = Number(percent);
                if (Number.isFinite(value) && value >= 0 && value <= 100) nutrients[name] = (nutrients[name] || 0) + massG * value / 100;
            });
        });
        const nutrientNames = Object.keys(nutrients);
        const nutrientResults = nutrientNames.length
            ? `<section class="nutrient-summary"><strong>${nutrientIncompleteItems.length ? 'Unsur hara terhitung dari data yang tersedia (belum lengkap)' : 'Estimasi unsur hara pupuk'}</strong><ul>${nutrientNames.map((name) => `<li>${escapeHtml(name)}: ${formatNumber(nutrients[name])} g terhitung${scenario.plantCount ? ` · ${formatNumber(nutrients[name] / scenario.plantCount)} g/tanaman` : ''}</li>`).join('')}</ul>${nutrientIncompleteItems.length ? `<p>Belum termasuk: ${nutrientIncompleteItems.map(escapeHtml).join(', ')}. Isi analisis hara dan densitas jika produk cair.</p>` : ''}</section>`
            : scenario.validItems.some((item) => item.category === 'Pupuk')
                ? '<p class="status">Data unsur hara belum tersedia atau satuan produk tidak dapat dikonversi. Kebutuhan dan biaya tetap dihitung.</p>' : '';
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
            ${nutrientResults}
            ${scenario.hasMissingPrice ? '<p class="status">Sebagian produk belum memiliki ukuran dan harga kemasan; total biaya belum lengkap.</p>' : ''}
        `;
        $('#priceStatus').textContent = scenario.totalCost == null ? 'Biaya belum lengkap' : 'Estimasi saja';
    }

    function getReadyDraft() {
        if (!lastScenario || lastScenario.water.totalWaterL <= 0) {
            throw new Error('Lengkapi kebutuhan air terlebih dahulu.');
        }
        if (!lastScenario.validItems.length || lastScenario.items.some((item) => (item.name || item.dosePerLiter) && (!item.name || item.quantity <= 0))) {
            throw new Error('Lengkapi nama produk dan dosis per liter untuk setiap produk.');
        }
        const items = lastScenario.validItems.map((item) => ({
            name: item.name,
            quantity: item.quantity,
            unit: item.unit,
            category: item.category,
            dose: numberValue(item.dosePerLiter),
            doseBasis: item.doseBasis,
            areaHa: item.areaHa || null,
            basisL: item.basisL,
            packageSize: numberValue(item.packageSize) || null,
            packagePrice: numberValue(item.packagePrice) || null,
            nutrients: item.nutrients || {},
            density: item.density || null,
            activeIngredient: item.activeIngredient || '',
            activeIngredientContent: item.activeIngredientContent || null,
            activeIngredientUnit: item.activeIngredientUnit || '',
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
                doseBasis: lastScenario.doseMode,
                areaHa: lastScenario.areaHa,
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
                    dose: item.dosePerLiter,
                    doseBasis: item.doseBasis,
                    areaHa: item.areaHa || null,
                    basisL: item.basisL,
                    packageSize: item.packageSize,
                    packagePrice: item.packagePrice,
                    nutrients: item.nutrients,
                    density: item.density,
                    activeIngredient: item.activeIngredient,
                    activeIngredientContent: item.activeIngredientContent,
                    activeIngredientUnit: item.activeIngredientUnit,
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
            ['Basis dosis', lastScenario.doseMode],
            ['Luas aplikasi (ha)', lastScenario.areaHa || ''],
            ['Cara hitung air', lastScenario.water.mode],
            ['Total air (L)', lastScenario.water.totalWaterL],
            ['Estimasi biaya produk (Rp)', lastScenario.totalCost == null ? 'Belum lengkap' : lastScenario.totalCost],
            ['Estimasi biaya produk per liter (Rp/L)', lastScenario.costPerLiter == null ? '' : lastScenario.costPerLiter],
            ['Estimasi biaya produk per tanaman (Rp/tanaman)', lastScenario.costPerPlant == null ? '' : lastScenario.costPerPlant],
            [],
            ['Produk', 'Kategori', 'Dosis', 'Basis dosis', 'Luas aplikasi (ha)', 'Perkiraan kebutuhan', 'Satuan', 'Ukuran kemasan', 'Harga kemasan (Rp)', 'Estimasi biaya (Rp)']
        ];
        lastScenario.items.filter((item) => item.name || item.dosePerLiter).forEach((item) => {
            rows.push([item.name, item.category, item.dosePerLiter, item.doseBasis, item.areaHa || '', item.quantity || '', item.unit, item.packageSize || '', item.packagePrice || '', item.cost == null ? '' : item.cost]);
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
                    nutrients: product.nutrients && typeof product.nutrients === 'object' ? product.nutrients : {},
                    density: numberValue(product.density),
                    activeIngredient: String(product.activeIngredient || ''),
                    activeIngredientContent: numberValue(product.activeIngredientContent),
                    activeIngredientUnit: String(product.activeIngredientUnit || ''),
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
        const legacyWater = scenario.waterMode === 'perPlant'
            ? numberValue(scenario.plantCount) * numberValue(scenario.waterPerPlantMl) / 1000 : 0;
        $('#waterMode').value = scenario.waterMode === 'tanks' ? 'tanks' : 'total';
        $('#totalWaterL').value = scenario.waterMode === 'tanks' ? '' : numberValue(scenario.totalWaterL) || legacyWater || '';
        $('#tankSizeL').value = scenario.tankSizeL || '16';
        $('#tankCount').value = scenario.tankCount || '';
        $('#doseMode').value = scenario.doseMode === 'perHa' ? 'perHa' : 'perLiter';
        $('#applicationAreaHa').value = scenario.applicationAreaHa || scenario.areaHa || '';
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
        renderCalibrationHistory();
        const settings = loadSettings();
        $('#scriptUrl').value = settings.url || '';
        $('#scriptPin').value = settings.pin || '';
        restoreScenario(loadScenario());
        if (!loadScenario()) $('#waterMode').value = 'total';
        if (!$('#calculatorProductRows').children.length) renderProductRow();

        ['scenarioLabel', 'plantCount', 'waterMode', 'totalWaterL', 'tankSizeL', 'tankCount', 'doseMode', 'applicationAreaHa'].forEach((id) => {
            $(`#${id}`).addEventListener('input', recalculate);
            $(`#${id}`).addEventListener('change', recalculate);
        });
        $('#addCalculatorProductBtn').addEventListener('click', () => {
            renderProductRow();
            recalculate();
        });
        $('#calculateScenarioBtn').addEventListener('click', () => {
            recalculate();
            $('#resultTitle').scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        $('#calculateCalibrationBtn').addEventListener('click', calculateCalibration);
        $('#saveCalibrationBtn').addEventListener('click', saveCalibration);
        $('#applyCalibrationBtn').addEventListener('click', applyCalibrationWater);
        ['calibrationAreaM2', 'calibrationWaterL', 'calibrationTargetHa', 'calibrationTankL', 'calibrationTimeMin', 'calibrationSpeedKmh', 'calibrationPressure'].forEach((id) => {
            $(`#${id}`).addEventListener('input', () => {
                lastCalibration = null;
                $('#calibrationResult').hidden = true;
                $('#saveCalibrationBtn').hidden = true;
                $('#applyCalibrationBtn').hidden = true;
            });
        });
        $('#resetScenarioBtn').addEventListener('click', () => {
            if (!window.confirm('Kosongkan semua isian skenario saat ini?')) return;
            $('#scenarioLabel').value = '';
            $('#plantCount').value = '';
            $('#waterMode').value = 'total';
            $('#totalWaterL').value = '';
            $('#tankSizeL').value = '16';
            $('#tankCount').value = '';
            $('#doseMode').value = 'perLiter';
            $('#applicationAreaHa').value = '';
            $('#calculatorProductRows').replaceChildren();
            renderProductRow();
            recalculate();
            $('#scenarioTitle').scrollIntoView({ behavior: 'smooth', block: 'start' });
            showToast('Skenario dikosongkan. Silakan mulai perhitungan baru.');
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
