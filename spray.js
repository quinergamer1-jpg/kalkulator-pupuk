(() => {
    'use strict';

    const DB_NAME = 'clipsmart-field-log';
    const DB_VERSION = 1;
    const STORE = 'sessions';
    const DRAFT_KEY = 'cs_application_draft_v1';
    const SETTINGS_KEY = 'cs_field_sync_v1';
    const SYNC_STATE_KEY = 'cs_field_sync_state_v1';
    const PRODUCT_CATALOG_KEY = 'cs_field_product_catalog_v1';
    const PRODUCT_PENDING_KEY = 'cs_field_product_pending_v1';
    const SESSION_DELETE_PENDING_KEY = 'cs_field_session_delete_pending_v1';
    const UNITS = ['ml', 'L', 'g', 'kg', 'pcs'];
    const CATEGORIES = ['Pupuk', 'Insektisida', 'Fungisida', 'Herbisida', 'Lainnya'];
    const METHODS = {
        spray: 'Spray / semprot',
        kocor: 'Kocor',
        tabur: 'Tabur'
    };
    const TABUR_TECHNIQUES = {
        sebar: 'Tabur sebar',
        tugal: 'Tugal / lubang',
        pupuk_dasar: 'Pupuk dasar'
    };
    const $ = (selector) => document.querySelector(selector);
    const escapeHtml = (value) => String(value == null ? '' : value)
        .replace(/[&<>"']/g, (char) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[char]);
    const toNumber = (value) => {
        const normalized = String(value == null ? '' : value).trim().replace(',', '.');
        if (!normalized) return 0;
        const result = Number(normalized);
        return Number.isFinite(result) && result > 0 ? result : 0;
    };
    const uid = () => (window.crypto && crypto.randomUUID)
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const todayLocal = () => {
        const date = new Date();
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    };
    const formatNumber = (value, digits = 2) => Number(value).toLocaleString('id-ID', {
        maximumFractionDigits: digits
    });
    const formatRupiah = (value) => `Rp ${Math.round(value).toLocaleString('id-ID')}`;
    const formatRupiahPrecise = (value) => `Rp ${Number(value).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`;

    let activeSession = null;
    let pendingDraft = null;
    let toastTimer = null;
    let syncing = false;
    let productCatalog = [];
    let availableProducts = [];
    let pendingProductChanges = [];

    function showToast(message) {
        const toast = $('#toast');
        toast.textContent = message;
        toast.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
    }

    function setStatus(element, message, kind) {
        element.textContent = message;
        element.className = `status${kind ? ` ${kind}` : ''}`;
    }

    function openDb() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);
            request.onupgradeneeded = () => {
                if (!request.result.objectStoreNames.contains(STORE)) {
                    request.result.createObjectStore(STORE, { keyPath: 'id' });
                }
            };
            request.onsuccess = () => {
                request.result.onversionchange = () => request.result.close();
                resolve(request.result);
            };
            request.onerror = () => reject(request.error || new Error('Database lokal gagal dibuka.'));
        });
    }

    const dbPromise = openDb();

    async function readAllSessions() {
        const db = await dbPromise;
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE, 'readonly');
            const request = transaction.objectStore(STORE).getAll();
            request.onsuccess = () => resolve(request.result || []);
            request.onerror = () => reject(request.error || new Error('Gagal membaca catatan lokal.'));
        });
    }

    async function writeSession(session) {
        const db = await dbPromise;
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE, 'readwrite');
            transaction.objectStore(STORE).put(session);
            transaction.oncomplete = () => resolve(session);
            transaction.onerror = () => reject(transaction.error || new Error('Gagal menyimpan catatan lokal.'));
            transaction.onabort = () => reject(transaction.error || new Error('Penyimpanan lokal dibatalkan.'));
        });
    }

    async function deleteSessionFromDb(id) {
        const db = await dbPromise;
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE, 'readwrite');
            transaction.objectStore(STORE).delete(id);
            transaction.oncomplete = resolve;
            transaction.onerror = () => reject(transaction.error || new Error('Gagal menghapus sesi yang sudah dihapus di Sheet.'));
            transaction.onabort = () => reject(transaction.error || new Error('Penghapusan sesi lokal dibatalkan.'));
        });
    }

    async function saveAllSessions(sessions) {
        const db = await dbPromise;
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE, 'readwrite');
            const store = transaction.objectStore(STORE);
            sessions.forEach((session) => store.put(session));
            transaction.oncomplete = resolve;
            transaction.onerror = () => reject(transaction.error || new Error('Gagal memulihkan backup.'));
            transaction.onabort = () => reject(transaction.error || new Error('Pemulihan backup dibatalkan.'));
        });
    }

    function normalizeProductCatalog(products) {
        if (!Array.isArray(products)) throw new Error('Daftar master produk dari Sheet tidak valid.');
        const byName = new Map();
        products.forEach((product) => {
            if (!product || typeof product.name !== 'string') {
                throw new Error('Ada baris master produk tanpa nama yang valid.');
            }
            const name = product.name.trim();
            if (!name || name.length > 100) return;
            const key = name.toLocaleLowerCase('id');
            if (byName.has(key)) return;
            byName.set(key, {
                name,
                category: CATEGORIES.includes(product.category) ? product.category : 'Pupuk',
                unit: UNITS.includes(product.unit) ? product.unit : 'ml',
                packageSize: toNumber(product.packageSize),
                packagePrice: toNumber(product.packagePrice),
                nutrients: product.nutrients && typeof product.nutrients === 'object' ? product.nutrients : {},
                density: toNumber(product.density),
                activeIngredient: String(product.activeIngredient || ''),
                activeIngredientContent: toNumber(product.activeIngredientContent),
                activeIngredientUnit: String(product.activeIngredientUnit || ''),
                active: product.active !== false,
                updatedAt: Number(product.updatedAt) || 0
            });
        });
        return [...byName.values()];
    }

    function loadPendingProductChanges() {
        try {
            const raw = localStorage.getItem(PRODUCT_PENDING_KEY);
            return raw ? normalizeProductCatalog(JSON.parse(raw)) : [];
        } catch (error) {
            console.error('Perubahan Master Produk tertunda tidak dapat dibaca:', error);
            return [];
        }
    }

    function saveProductState() {
        localStorage.setItem(PRODUCT_CATALOG_KEY, JSON.stringify(productCatalog));
        localStorage.setItem(PRODUCT_PENDING_KEY, JSON.stringify(pendingProductChanges));
    }

    function loadProductCatalog() {
        try {
            const raw = localStorage.getItem(PRODUCT_CATALOG_KEY);
            return raw ? normalizeProductCatalog(JSON.parse(raw)) : [];
        } catch (error) {
            console.error('Master produk lokal tidak dapat dibaca:', error);
            return [];
        }
    }

    function getSettings() {
        try {
            return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
        } catch (error) {
            console.error('Pengaturan sinkron tidak dapat dibaca:', error);
            return {};
        }
    }

    function saveSettings() {
        const settings = {
            url: $('#scriptUrlInput').value.trim(),
            pin: $('#pinInput').value
        };
        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
            setStatus($('#syncStatus'), 'Pengaturan disimpan hanya di perangkat ini.', 'success');
        } catch (error) {
            console.error('Pengaturan sinkron gagal disimpan:', error);
            setStatus($('#syncStatus'), 'Gagal menyimpan pengaturan di perangkat.', 'error');
        }
    }

    function getSyncState() {
        try {
            return JSON.parse(localStorage.getItem(SYNC_STATE_KEY) || '{"since":0}');
        } catch (error) {
            console.error('Status sinkron tidak dapat dibaca:', error);
            return { since: 0 };
        }
    }

    function saveSyncState(state) {
        localStorage.setItem(SYNC_STATE_KEY, JSON.stringify(state));
    }

    function getPendingSessionDeletes() {
        try {
            const value = JSON.parse(localStorage.getItem(SESSION_DELETE_PENDING_KEY) || '[]');
            return Array.isArray(value) ? [...new Set(value.filter((id) => typeof id === 'string' && id))] : [];
        } catch (error) {
            console.error('Antrean penghapusan sesi tidak dapat dibaca:', error);
            return [];
        }
    }

    function savePendingSessionDeletes(ids) {
        localStorage.setItem(SESSION_DELETE_PENDING_KEY, JSON.stringify([...new Set(ids)]));
    }

    function newSessionRecord(fields) {
        const now = Date.now();
        return {
            id: uid(),
            ...fields,
            batches: [],
            createdAt: now,
            updatedAt: now,
            syncedAt: 0
        };
    }

    function readSessionFields() {
        const land = $('#landInput').value.trim();
        const date = $('#dateInput').value;
        const method = $('#methodInput').value;
        if (!land || !date || !METHODS[method]) {
            setStatus($('#sessionStatus'), 'Isi nama/penanda lahan, tanggal, dan metode aplikasi.', 'error');
            return null;
        }
        if (method === 'tabur' && !TABUR_TECHNIQUES[$('#taburTechniqueInput').value]) {
            setStatus($('#sessionStatus'), 'Pilih teknik Tabur yang valid.', 'error');
            return null;
        }
        const plantCountRaw = $('#plantCountInput').value.trim();
        const plantCount = toNumber(plantCountRaw);
        if (plantCountRaw && (!Number.isInteger(plantCount) || plantCount < 1)) {
            setStatus($('#sessionStatus'), 'Jumlah tanaman harus berupa bilangan bulat lebih dari nol.', 'error');
            return null;
        }
        const areaM2Raw = $('#areaM2Input').value.trim();
        const areaM2 = toNumber(areaM2Raw);
        if (areaM2Raw && areaM2 <= 0) {
            setStatus($('#sessionStatus'), 'Luas Tabur harus lebih dari nol.', 'error');
            return null;
        }
        const pointsRaw = $('#applicationPointsInput').value.trim();
        const applicationPoints = toNumber(pointsRaw);
        if (pointsRaw && (!Number.isInteger(applicationPoints) || applicationPoints < 1)) {
            setStatus($('#sessionStatus'), 'Jumlah lubang/titik harus bilangan bulat lebih dari nol.', 'error');
            return null;
        }
        const taburDoseBasis = $('#taburTechniqueInput').value === 'tugal' ? 'point' : 'm2';
        const taburDoseInput = taburDoseBasis === 'point' ? $('#taburPointDoseInput') : $('#taburAreaDoseInput');
        const taburDoseRate = method === 'tabur' ? toNumber(taburDoseInput.value) : 0;
        if (method === 'tabur' && taburDoseInput.value.trim() && taburDoseRate <= 0) {
            setStatus($('#sessionStatus'), 'Dosis campuran Tabur harus lebih dari nol.', 'error');
            return null;
        }
        return {
            land,
            date,
            method,
            technique: method === 'tabur' ? $('#taburTechniqueInput').value : '',
            plantCount: plantCount || null,
            areaM2: method === 'tabur' ? areaM2 || null : null,
            applicationPoints: method === 'tabur' ? applicationPoints || null : null,
            taburDoseBasis: method === 'tabur' ? taburDoseBasis : '',
            taburDoseRate: method === 'tabur' ? taburDoseRate || null : null,
            note: $('#noteInput').value.trim()
        };
    }

    function updateSessionFields() {
        if (!activeSession) return false;
        const fields = readSessionFields();
        if (!fields) return false;
        Object.assign(activeSession, fields);
        activeSession.updatedAt = Date.now();
        return true;
    }

    async function saveSessionDetails() {
        if (!activeSession) {
            showToast('Buat sesi terlebih dahulu.');
            return;
        }
        if (!updateSessionFields()) return;
        try {
            await writeSession(activeSession);
            setStatus($('#sessionStatus'), `Detail sesi tersimpan: ${activeSession.land} — ${activeSession.date}.`, 'success');
            await renderEverything();
            syncCloud(false);
        } catch (error) {
            console.error('Detail sesi gagal disimpan:', error);
            setStatus($('#sessionStatus'), `Gagal menyimpan detail: ${error.message}`, 'error');
        }
    }

    function setSessionForm(session) {
        $('#landInput').value = session.land || '';
        $('#dateInput').value = session.date || todayLocal();
        const legacyTechnique = { tugal: 'tugal', pupuk_dasar: 'pupuk_dasar' };
        const method = METHODS[session.method] ? session.method : 'tabur';
        $('#methodInput').value = method;
        $('#taburTechniqueInput').value = TABUR_TECHNIQUES[session.technique]
            ? session.technique
            : (legacyTechnique[session.method] || 'sebar');
        $('#plantCountInput').value = session.plantCount || '';
        $('#areaM2Input').value = session.areaM2 || '';
        $('#applicationPointsInput').value = session.applicationPoints || '';
        $('#taburAreaDoseInput').value = session.taburDoseBasis === 'm2' ? session.taburDoseRate || '' : '';
        $('#taburPointDoseInput').value = session.taburDoseBasis === 'point' ? session.taburDoseRate || '' : '';
        $('#noteInput').value = session.note || '';
        updateMethodUI();
        $('#batchPanel').hidden = false;
        $('#summaryPanel').hidden = false;
        setStatus($('#sessionStatus'), `Sesi aktif: ${session.land} — ${session.date}.`, 'success');
    }

    function renderDraftEstimate(draft) {
        const panel = $('#draftEstimatePanel');
        const estimate = draft && draft.estimate;
        const items = estimate && Array.isArray(estimate.items) ? estimate.items : (draft && draft.items) || [];
        if (!draft || !items.length) {
            panel.hidden = true;
            panel.replaceChildren();
            return;
        }
        const water = estimate && Number(estimate.waterTotalL) > 0
            ? Number(estimate.waterTotalL)
            : Number(draft.waterL) || 0;
        const cost = estimate && estimate.totalCost != null && Number.isFinite(Number(estimate.totalCost))
            ? Number(estimate.totalCost)
            : null;
        const itemLines = items.map((item) => {
            const quantity = Number(item.plannedQuantity || item.quantity) || 0;
            return `<li>${escapeHtml(item.name)}: rencana ${formatNumber(quantity)} ${escapeHtml(item.unit || 'g')}</li>`;
        }).join('');
        panel.innerHTML = `
            <strong>Rencana / estimasi dari ${escapeHtml(estimate && estimate.source || draft.source || 'racikan')}</strong>
            <p>${water > 0 ? `Air rencana: ${formatNumber(water)} L · ` : ''}${estimate && estimate.plantCount ? `Tanaman rencana: ${formatNumber(estimate.plantCount, 0)}` : ''}${cost != null ? ` · Biaya rencana: ${formatRupiah(cost)}` : ''}</p>
            <ul>${itemLines}</ul>
            <p>Angka di atas hanya acuan. Periksa dan ubah kolom jumlah aktual sebelum konfirmasi.</p>`;
        panel.hidden = false;
        const plannedCosts = items.filter((item) => item.cost != null || item.plannedCost != null)
            .map((item) => '<li>' + escapeHtml(item.name) + ': rencana biaya ' +
                formatRupiah(item.plannedCost == null ? item.cost : item.plannedCost) + '</li>').join('');
        if (plannedCosts) panel.insertAdjacentHTML('beforeend', '<strong>Biaya rencana per produk</strong><ul>' + plannedCosts + '</ul>');
        const areaHa = Number(estimate && estimate.areaHa) || 0;
        const tankSizeL = Number(estimate && estimate.tankSizeL) || 0;
        const tankCount = Number(estimate && estimate.tankCount) || 0;
        const planDetails = [];
        if (areaHa > 0) planDetails.push('Luas rencana: ' + formatNumber(areaHa) + ' ha');
        if (tankSizeL > 0 && tankCount > 0) planDetails.push('Tangki rencana: ' + formatNumber(tankCount) + ' × ' + formatNumber(tankSizeL) + ' L');
        if (estimate && Number(estimate.costPerPlant) > 0) planDetails.push('Biaya rencana/tanaman: ' + formatRupiahPrecise(estimate.costPerPlant));
        if (planDetails.length) panel.insertAdjacentHTML('beforeend', '<p>' + planDetails.map(escapeHtml).join(' · ') + '</p>');
        panel.insertAdjacentHTML('beforeend', renderNutrientSummary(
            getNutrientSummary(items, true), Number(estimate && estimate.plantCount) || Number(draft.plantCount) || 0, 'Unsur hara rencana'
        ));
    }

    function getNutrientSummary(items, usePlannedQuantity = false) {
        const totals = Object.create(null);
        const incompleteProducts = [];
        (items || []).forEach((item) => {
            if (item.category !== 'Pupuk') return;
            const unit = String(item.unit || '');
            const density = toNumber(item.density);
            const factor = unit === 'g' ? 1 : unit === 'kg' ? 1000
                : unit === 'ml' && density > 0 ? density
                    : unit === 'L' && density > 0 ? density * 1000 : 0;
            const values = item.nutrients && typeof item.nutrients === 'object' ? item.nutrients : {};
            const keys = Object.keys(values).filter((key) => Number(values[key]) > 0);
            if (!factor || !keys.length) {
                incompleteProducts.push(item.name || 'Produk pupuk');
                return;
            }
            const quantity = toNumber(usePlannedQuantity && item.plannedQuantity != null ? item.plannedQuantity : item.quantity);
            keys.forEach((key) => {
                const percent = Number(values[key]);
                if (Number.isFinite(percent) && percent <= 100) {
                    totals[key] = (totals[key] || 0) + quantity * factor * percent / 100;
                }
            });
        });
        return { totals, incompleteProducts };
    }

    function renderNutrientSummary(summary, plantCount, title) {
        const names = Object.keys(summary.totals);
        if (!names.length && !summary.incompleteProducts.length) return '';
        if (!names.length) {
            return '<p class="nutrient-summary"><strong>' + escapeHtml(title) +
                ' belum tersedia.</strong> Isi analisis hara di Master Produk untuk menghitung kontribusi.</p>';
        }
        const partial = summary.incompleteProducts.length > 0;
        const lines = names.map((name) => '<li>' + escapeHtml(name) + ': ' +
            formatNumber(summary.totals[name]) + ' g total' +
            (plantCount > 0 ? ' · ' + formatNumber(summary.totals[name] / plantCount) + ' g/tanaman' : '') +
            '</li>').join('');
        const incomplete = partial
            ? '<p>Belum termasuk: ' + summary.incompleteProducts.map(escapeHtml).join(', ') +
                '. Periksa analisis hara dan densitas produk cair.</p>'
            : '';
        return '<section class="nutrient-summary"><strong>' + escapeHtml(title) +
            (partial ? ' (data sebagian)' : '') + '</strong><ul>' + lines + '</ul>' + incomplete + '</section>';
    }

    function methodLabel(session) {
        const technique = session.technique || (session.method === 'tugal' ? 'tugal' : session.method === 'pupuk_dasar' ? 'pupuk_dasar' : '');
        if (session.method === 'tabur' || session.method === 'tugal' || session.method === 'pupuk_dasar') {
            return `${METHODS.tabur} · ${TABUR_TECHNIQUES[technique] || TABUR_TECHNIQUES.sebar}`;
        }
        return METHODS[session.method] || 'Metode lama';
    }

    function dayDifference(later, earlier) {
        const laterParts = String(later).split('-').map(Number);
        const earlierParts = String(earlier).split('-').map(Number);
        if (laterParts.length !== 3 || earlierParts.length !== 3) return null;
        const laterTime = Date.UTC(laterParts[0], laterParts[1] - 1, laterParts[2]);
        const earlierTime = Date.UTC(earlierParts[0], earlierParts[1] - 1, earlierParts[2]);
        const difference = Math.round((laterTime - earlierTime) / 86400000);
        return Number.isFinite(difference) && difference > 0 ? difference : null;
    }

    function previousSprayInterval(session, productName, sessions) {
        if (session.method !== 'spray') return null;
        const landKey = String(session.land || '').trim().toLocaleLowerCase('id');
        const productKey = String(productName || '').trim().toLocaleLowerCase('id');
        let previousDate = '';
        sessions.forEach((candidate) => {
            if (candidate.id === session.id || candidate.method !== 'spray'
                || String(candidate.land || '').trim().toLocaleLowerCase('id') !== landKey
                || !(candidate.date < session.date)) return;
            const usedProduct = (candidate.batches || []).some((batch) =>
                (batch.items || []).some((item) => String(item.name || '').trim().toLocaleLowerCase('id') === productKey));
            if (usedProduct && candidate.date > previousDate) previousDate = candidate.date;
        });
        return previousDate ? dayDifference(session.date, previousDate) : null;
    }

    function loadSession(session) {
        activeSession = session;
        setSessionForm(session);
        $('#batchPanel').hidden = true;
        renderEverything();
        $('#summaryPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function addProductRow(item = {}) {
        const row = document.createElement('div');
        row.className = 'product-row';
        row.innerHTML = `
            <label>Nama produk (ketik untuk mencari)
                <input class="product-name" list="productCatalog" maxlength="100" placeholder="Ketik nama untuk melihat saran" value="${escapeHtml(item.name || '')}">
            </label>
            <label class="product-quantity-label">Jumlah aktual / racik
                <input class="product-qty" type="number" min="0" step="any" inputmode="decimal" placeholder="0" value="${escapeHtml(item.qty == null ? '' : item.qty)}">
                <small class="number-preview quantity-preview"></small>
                <small class="planned-quantity" ${item.plannedQuantity > 0 ? '' : 'hidden'}>Rencana: ${formatNumber(item.plannedQuantity)} ${escapeHtml(item.unit || 'ml')}</small>
            </label>
            <label>Satuan
                <select class="product-unit">${UNITS.map((unit) => `<option value="${unit}"${unit === (item.unit || 'ml') ? ' selected' : ''}>${unit}</option>`).join('')}</select>
            </label>
            <button type="button" class="remove-row danger" aria-label="Hapus produk">×</button>
            <div class="dose-fields">
                <label>Jenis produk
                    <select class="product-category">${CATEGORIES.map((category) => `<option value="${category}"${category === (item.category || 'Pupuk') ? ' selected' : ''}>${category}</option>`).join('')}</select>
                </label>
                <label class="dose-reference">Dosis per acuan (opsional)
                    <input class="product-dose" type="number" min="0" step="any" inputmode="decimal" placeholder="Contoh: 8" value="${escapeHtml(item.dose || '')}">
                </label>
                <label class="dose-reference">Untuk air (liter)
                    <input class="product-basis" type="number" min="0" step="any" inputmode="decimal" placeholder="Contoh: 16" value="${escapeHtml(item.basisL || '')}">
                </label>
                <label>Isi kemasan ${item.unit || 'ml'} (opsional)
                    <input class="package-size" type="number" min="0" step="any" inputmode="decimal" placeholder="Contoh: 500" value="${escapeHtml(item.packageSize || '')}">
                    <small class="number-preview package-size-preview"></small>
                </label>
                <label>Harga kemasan (Rp, opsional)
                    <input class="package-price" type="number" min="0" step="1" inputmode="numeric" placeholder="Contoh: 68000" value="${escapeHtml(item.packagePrice || '')}">
                    <small class="number-preview package-price-preview"></small>
                </label>
            </div>`;
        if (Number(item.plannedQuantity) > 0) {
            row.dataset.hasPlan = 'true';
            row.dataset.plannedQuantity = String(item.plannedQuantity);
            row.dataset.plannedCost = item.plannedCost == null ? '' : String(item.plannedCost);
        }
        if (Number(item.compositionRatio) > 0) row.dataset.compositionRatio = String(item.compositionRatio);
        if (item.nutrients) row.dataset.nutrients = JSON.stringify(item.nutrients);
        if (Number(item.density) > 0) row.dataset.density = String(item.density);
        row.dataset.activeIngredient = item.activeIngredient || '';
        row.dataset.activeIngredientContent = item.activeIngredientContent ? String(item.activeIngredientContent) : '';
        row.dataset.activeIngredientUnit = item.activeIngredientUnit || '';
        $('#productRows').appendChild(row);
        updateProductInputPreviews(row);
        row.querySelector('.product-name').addEventListener('change', () => applyProductDefaults(row));
        row.addEventListener('input', (event) => {
            if (event.target.classList.contains('product-qty')) row.dataset.actualEdited = 'true';
            updateProductInputPreviews(row);
            if (event.target.classList.contains('product-dose') || event.target.classList.contains('product-basis')) {
                calculateProductRow(row);
            }
            updateTaburEstimate();
        });
        row.addEventListener('change', updateTaburEstimate);
        row.querySelector('.remove-row').addEventListener('click', () => {
            row.remove();
            if (!$('#productRows').children.length) addProductRow();
        });
        updateMethodUI();
        calculateProductRow(row);
    }

    function updateMethodUI() {
        const method = $('#methodInput').value;
        const isTabur = method === 'tabur';
        const needsWater = method === 'spray' || method === 'kocor';
        const needsDoseReference = method === 'spray';
        const isTugal = $('#taburTechniqueInput').value === 'tugal';
        $('#taburTechniqueField').hidden = !isTabur;
        $('#taburMeasureFields').hidden = !isTabur;
        $('#areaM2Input').closest('label').hidden = !isTabur || isTugal;
        $('#applicationPointsInput').closest('label').hidden = !isTabur || !isTugal;
        $('#taburAreaDoseField').hidden = !isTabur || isTugal;
        $('#taburPointDoseField').hidden = !isTabur || !isTugal;
        $('#plantCountField').hidden = false;
        $('#waterField').hidden = !needsWater;
        $('#repeatField').hidden = !needsWater;
        $('#quickVolumes').hidden = !needsWater;
        $('#batchTitle').textContent = method === 'spray'
            ? activeSession ? 'Tambah batch Spray' : 'Spray: hitung dosis dan catat aktual'
            : method === 'kocor'
                ? activeSession ? 'Tambah batch Kocor' : 'Kocor: rencana formula dan pemakaian aktual'
                : activeSession ? 'Tambah batch Tabur' : 'Tabur: acuan formula dan jumlah aktual';
        $('#methodInstructions').textContent = isTabur
            ? 'Gunakan komposisi racikan dan basis luas/titik sebagai acuan bila tersedia. Koreksi jumlah aktual tiap produk; air dan tangki tidak diperlukan.'
            : method === 'kocor'
                ? 'Rencana formula ditampilkan sebagai acuan. Isi air per racikan dan jumlah produk yang benar-benar dikocor.'
                : 'Masukkan dosis produk per liter atau tangki untuk melihat rencana. Koreksi jumlah aktual dan air sebelum konfirmasi.';
        $('#productRows').querySelectorAll('.product-row').forEach((row) => {
            row.querySelectorAll('.dose-reference').forEach((field) => { field.hidden = !needsDoseReference; });
            row.querySelector('.product-quantity-label').firstChild.textContent = isTabur
                ? 'Jumlah aktual ditabur'
                : method === 'kocor'
                    ? 'Jumlah aktual dikocor'
                    : 'Jumlah aktual disemprot';
        });
        updateTaburEstimate();
    }

    function applyProductDefaults(row) {
        const nameInput = row.querySelector('.product-name');
        const name = nameInput.value.trim().toLocaleLowerCase('id');
        const product = availableProducts.find((item) => item.name.toLocaleLowerCase('id') === name);
        if (!product) return;

        nameInput.value = product.name;
        row.querySelector('.product-category').value = product.category;
        row.dataset.nutrients = JSON.stringify(product.nutrients || {});
        row.dataset.density = product.density ? String(product.density) : '';
        row.dataset.activeIngredient = product.activeIngredient || '';
        row.dataset.activeIngredientContent = product.activeIngredientContent ? String(product.activeIngredientContent) : '';
        row.dataset.activeIngredientUnit = product.activeIngredientUnit || '';
        if (row.dataset.hasPlan === 'true' && product.unit !== row.querySelector('.product-unit').value) {
            row.querySelector('.package-size').value = '';
            row.querySelector('.package-price').value = '';
            calculateProductRow(row);
            return;
        }
        row.querySelector('.product-unit').value = product.unit;
        row.querySelector('.package-size').value = product.packageSize || '';
        row.querySelector('.package-price').value = product.packagePrice || '';
        updateProductInputPreviews(row);
        calculateProductRow(row);
        updateTaburEstimate();
    }

    function calculateProductRow(row) {
        const water = toNumber($('#waterInput').value);
        const dose = toNumber(row.querySelector('.product-dose').value);
        const basis = toNumber(row.querySelector('.product-basis').value);
        const qty = row.querySelector('.product-qty');
        const unit = row.querySelector('.product-unit').value;
        if ($('#methodInput').value === 'spray' && water > 0 && dose > 0 && basis > 0 && row.dataset.hasPlan !== 'true') {
            const calculated = (dose / basis) * water;
            qty.value = Number(calculated.toFixed(6)).toString();
        }
        row.querySelectorAll('.package-size').forEach((input) => {
            input.parentElement.firstChild.textContent = `Isi kemasan ${unit} (opsional)`;
        });
        updateProductInputPreviews(row);
    }

    function updateProductInputPreviews(row) {
        const unit = row.querySelector('.product-unit').value;
        const quantity = toNumber(row.querySelector('.product-qty').value);
        const size = toNumber(row.querySelector('.package-size').value);
        const price = toNumber(row.querySelector('.package-price').value);
        row.querySelector('.quantity-preview').textContent = quantity > 0 ? `Jumlah: ${formatNumber(quantity)} ${unit}` : 'Masukkan jumlah aktual';
        row.querySelector('.package-size-preview').textContent = size > 0 ? `Isi: ${formatNumber(size)} ${unit}` : 'Isi kemasan produk';
        row.querySelector('.package-price-preview').textContent = price > 0 ? `Harga: ${formatRupiah(price)} / kemasan` : 'Contoh: Rp 25.000';
    }

    function updateTaburEstimate() {
        if ($('#methodInput').value !== 'tabur') return;
        const isTugal = $('#taburTechniqueInput').value === 'tugal';
        const rate = toNumber(isTugal ? $('#taburPointDoseInput').value : $('#taburAreaDoseInput').value);
        const basisCount = isTugal
            ? toNumber($('#applicationPointsInput').value)
            : toNumber($('#areaM2Input').value);
        if (rate <= 0 || basisCount <= 0) return;
        const totalMixGrams = rate * basisCount;
        $('#productRows').querySelectorAll('.product-row').forEach((row) => {
            const ratio = Number(row.dataset.compositionRatio) || 0;
            if (ratio <= 0) return;
            const unit = row.querySelector('.product-unit').value;
            const quantity = unit === 'kg' ? totalMixGrams * ratio / 1000 : unit === 'g' ? totalMixGrams * ratio : 0;
            if (quantity <= 0) return;
            const packageSize = toNumber(row.querySelector('.package-size').value);
            const packagePrice = toNumber(row.querySelector('.package-price').value);
            row.dataset.hasPlan = 'true';
            row.dataset.plannedQuantity = String(Number(quantity.toFixed(6)));
            row.dataset.plannedCost = packageSize > 0 && packagePrice > 0
                ? String(Math.round(quantity / packageSize * packagePrice))
                : '';
            const plannedLabel = row.querySelector('.planned-quantity');
            plannedLabel.textContent = `Rencana racikan: ${formatNumber(quantity)} ${unit}`;
            plannedLabel.hidden = false;
            if (row.dataset.actualEdited !== 'true') {
                row.querySelector('.product-qty').value = Number(quantity.toFixed(6)).toString();
            }
        });
    }

    function resetBatchForm() {
        $('#waterInput').value = '';
        $('#repeatInput').value = '1';
        $('#productRows').replaceChildren();
        addProductRow();
    }

    function clearActiveSessionAfterRemoteDeletion(message = 'Sesi ini dihapus dari Sheet dan di perangkat.') {
        activeSession = null;
        $('#landInput').value = '';
        $('#dateInput').value = todayLocal();
        $('#methodInput').value = 'spray';
        $('#methodInput').disabled = false;
        $('#taburTechniqueInput').value = 'sebar';
        $('#plantCountInput').value = '';
        $('#areaM2Input').value = '';
        $('#applicationPointsInput').value = '';
        $('#taburAreaDoseInput').value = '';
        $('#taburPointDoseInput').value = '';
        $('#noteInput').value = '';
        renderDraftEstimate(null);
        updateMethodUI();
        resetBatchForm();
        $('#batchPanel').hidden = false;
        $('#summaryPanel').hidden = true;
        $('#saveSessionBtn').hidden = true;
        setStatus($('#sessionStatus'), message, 'success');
    }

    function unitInfo(unit) {
        if (unit === 'ml' || unit === 'L') return { group: 'volume', factor: unit === 'L' ? 1000 : 1, base: 'ml' };
        if (unit === 'g' || unit === 'kg') return { group: 'mass', factor: unit === 'kg' ? 1000 : 1, base: 'g' };
        return { group: 'count', factor: 1, base: 'pcs' };
    }

    function displayQuantity(baseQuantity, group) {
        if (group === 'volume' && baseQuantity >= 1000) return `${formatNumber(baseQuantity / 1000)} L`;
        if (group === 'volume') return `${formatNumber(baseQuantity)} ml`;
        if (group === 'mass' && baseQuantity >= 1000) return `${formatNumber(baseQuantity / 1000)} kg`;
        if (group === 'mass') return `${formatNumber(baseQuantity)} g`;
        return `${formatNumber(baseQuantity)} pcs`;
    }

    function collectBatchItems(repeatCount, waterPerBatch) {
        const items = [];
        for (const row of $('#productRows').children) {
            const name = row.querySelector('.product-name').value.trim();
            const perBatch = toNumber(row.querySelector('.product-qty').value);
            if (!name && !perBatch) continue;
            if (!name || perBatch <= 0) {
                throw new Error('Setiap baris produk harus memiliki nama dan jumlah lebih dari nol.');
            }
            const unit = row.querySelector('.product-unit').value;
            const info = unitInfo(unit);
            const packageSize = toNumber(row.querySelector('.package-size').value);
            const packagePrice = toNumber(row.querySelector('.package-price').value);
            const dose = $('#methodInput').value === 'spray' ? toNumber(row.querySelector('.product-dose').value) : 0;
            const basisL = $('#methodInput').value === 'spray' ? toNumber(row.querySelector('.product-basis').value) : 0;
            const plannedQuantity = row.dataset.hasPlan === 'true'
                ? Number(row.dataset.plannedQuantity)
                : dose > 0 && basisL > 0 && waterPerBatch > 0
                    ? Number((dose / basisL * waterPerBatch * repeatCount).toFixed(6))
                    : null;
            const plannedCost = row.dataset.hasPlan === 'true' && row.dataset.plannedCost !== ''
                ? Number(row.dataset.plannedCost)
                : plannedQuantity != null && packageSize > 0 && packagePrice > 0
                    ? Math.round(plannedQuantity / packageSize * packagePrice)
                    : null;
            const cost = packageSize > 0 && packagePrice > 0
                ? (perBatch * repeatCount * info.factor / (packageSize * info.factor)) * packagePrice
                : null;
            items.push({
                name,
                quantity: Number((perBatch * repeatCount).toFixed(6)),
                perBatch: Number(perBatch.toFixed(6)),
                plannedQuantity,
                plannedCost,
                unit,
                category: row.querySelector('.product-category').value,
                dose: dose || null,
                basisL: basisL || null,
                packageSize: packageSize || null,
                packagePrice: packagePrice || null,
                nutrients: JSON.parse(row.dataset.nutrients || '{}'),
                density: toNumber(row.dataset.density) || null,
                activeIngredient: row.dataset.activeIngredient || '',
                activeIngredientContent: toNumber(row.dataset.activeIngredientContent) || null,
                activeIngredientUnit: row.dataset.activeIngredientUnit || '',
                cost: cost == null ? null : Math.round(cost)
            });
        }
        if (!items.length) throw new Error('Tambahkan minimal satu produk dengan jumlah aktual.');
        return items;
    }

    async function confirmBatch() {
        const fields = readSessionFields();
        if (!fields) return;
        const isTabur = fields.method === 'tabur';
        const repeats = isTabur ? 1 : Math.floor(toNumber($('#repeatInput').value));
        if (repeats < 1 || repeats > 1000) {
            showToast('Jumlah racik harus antara 1 dan 1000.');
            return;
        }
        const waterInput = isTabur ? '' : $('#waterInput').value;
        const waterPerBatch = isTabur ? 0 : toNumber(waterInput);
        if (!isTabur && waterPerBatch <= 0) {
            showToast('Isi volume air untuk Spray atau Kocor.');
            return;
        }
        let items;
        try {
            items = collectBatchItems(repeats, waterPerBatch);
        } catch (error) {
            showToast(error.message);
            return;
        }
        const waterTotal = waterPerBatch > 0 ? Number((waterPerBatch * repeats).toFixed(6)) : null;
        const prompt = `Konfirmasi pemakaian aktual ${methodLabel(fields)}${items.length ? `, ${items.length} produk` : ''}${repeats > 1 ? `, ${repeats} racikan` : ''}${waterTotal ? `, total air ${formatNumber(waterTotal)} L` : ''}?`;
        if (!window.confirm(prompt)) return;
        const targetSession = activeSession || newSessionRecord(fields);
        Object.assign(targetSession, fields);
        const draftEstimate = pendingDraft && pendingDraft.method === fields.method
            ? pendingDraft.estimate || {
                source: pendingDraft.source || 'Formula',
                waterTotalL: pendingDraft.waterL || null,
                plantCount: pendingDraft.plantCount || null,
                items: (pendingDraft.items || []).map((item) => ({
                    name: item.name,
                    quantity: item.plannedQuantity || item.quantity,
                    unit: item.unit,
                    category: item.category || 'Pupuk',
                    dose: item.dose || null,
                    basisL: item.basisL || null,
                    cost: item.plannedCost == null ? null : item.plannedCost
                }))
            }
            : null;
        const plannedItems = items.filter((item) => item.plannedQuantity != null);
        const estimate = draftEstimate || (
            plannedItems.length || (!isTabur && waterTotal) || fields.areaM2 || fields.applicationPoints
                ? {
                    source: 'Catat Aplikasi',
                    waterTotalL: isTabur ? null : waterTotal,
                    plantCount: fields.plantCount,
                    areaM2: fields.areaM2,
                    applicationPoints: fields.applicationPoints,
                    items: plannedItems.map((item) => ({
                        name: item.name,
                        quantity: item.plannedQuantity,
                        unit: item.unit,
                        category: item.category,
                        dose: item.dose,
                        basisL: item.basisL,
                        cost: item.plannedCost
                    }))
                }
                : null
        );
        const batch = {
            id: uid(),
            method: targetSession.method,
            confirmedAt: Date.now(),
            repeats,
            waterPerBatch: waterPerBatch || null,
            waterTotal: isTabur ? null : waterTotal,
            estimate: estimate ? JSON.parse(JSON.stringify(estimate)) : null,
            items
        };
        targetSession.batches.push(batch);
        targetSession.updatedAt = Date.now();
        try {
            await writeSession(targetSession);
            activeSession = targetSession;
            if (pendingDraft) localStorage.removeItem(DRAFT_KEY);
            pendingDraft = null;
            $('#methodInput').disabled = false;
            $('#draftEstimatePanel').hidden = true;
            $('#saveSessionBtn').hidden = false;
            $('#batchPanel').hidden = true;
            $('#summaryPanel').hidden = false;
            setStatus($('#sessionStatus'), `Pemakaian batch tersimpan untuk ${activeSession.land}.`, 'success');
            resetBatchForm();
            await renderEverything();
            syncCloud(false);
            $('#summaryPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch (error) {
            console.error('Batch gagal disimpan:', error);
            setStatus($('#sessionStatus'), `Gagal menyimpan batch: ${error.message}`, 'error');
        }
    }

    async function removeBatch(batchId) {
        if (!activeSession || !window.confirm('Hapus batch ini dari catatan? Rekap akan dihitung ulang.')) return;
        activeSession.batches = activeSession.batches.filter((batch) => batch.id !== batchId);
        activeSession.updatedAt = Date.now();
        try {
            await writeSession(activeSession);
            await renderEverything();
            syncCloud(false);
        } catch (error) {
            console.error('Batch gagal dihapus:', error);
            showToast(`Gagal menghapus batch: ${error.message}`);
        }
    }

    async function removeSession(session) {
        const batchCount = (session.batches || []).length;
        const productCount = (session.batches || []).reduce((sum, batch) => sum + (batch.items || []).length, 0);
        const label = session.land || 'Tanpa nama lahan';
        if (!window.confirm(`Hapus sesi "${label}" tanggal ${session.date || '—'} beserta ${batchCount} batch dan ${productCount} catatan produk? Penghapusan berlaku di perangkat ini dan akan diteruskan ke Google Sheets saat sinkronisasi. Tindakan ini tidak dapat dibatalkan.`)) return;

        const pendingDeletes = getPendingSessionDeletes();
        if (!pendingDeletes.includes(session.id)) pendingDeletes.push(session.id);
        try {
            savePendingSessionDeletes(pendingDeletes);
            await deleteSessionFromDb(session.id);
            if (activeSession && activeSession.id === session.id) {
                clearActiveSessionAfterRemoteDeletion('Sesi dihapus dari perangkat dan menunggu sinkronisasi ke Google Sheets.');
            }
            await renderEverything();
            setStatus($('#syncStatus'), 'Sesi dihapus dari perangkat dan menunggu sinkronisasi ke Google Sheets.', '');
            syncCloud(false);
        } catch (error) {
            console.error('Sesi gagal dihapus:', error);
            showToast(`Gagal menghapus sesi: ${error.message}`);
        }
    }

    function aggregateItems(sessions) {
        const totals = new Map();
        let totalCost = 0;
        let hasAnyCost = false;
        let hasMissingCost = false;
        sessions.forEach((session) => (session.batches || []).forEach((batch) => {
            (batch.items || []).forEach((item) => {
                const info = unitInfo(item.unit);
                const category = item.category || 'Lainnya';
                const key = `${item.name.trim().toLocaleLowerCase()}|${info.group}|${category}`;
                const current = totals.get(key) || {
                    name: item.name, category, group: info.group, quantity: 0, cost: 0,
                    hasCost: false, hasMissingCost: false
                };
                current.quantity += toNumber(item.quantity) * info.factor;
                if (item.cost !== null && item.cost !== undefined && item.cost !== ''
                    && Number.isFinite(Number(item.cost))) {
                    current.cost += Number(item.cost);
                    current.hasCost = true;
                    totalCost += Number(item.cost);
                    hasAnyCost = true;
                } else {
                    current.hasMissingCost = true;
                    hasMissingCost = true;
                }
                totals.set(key, current);
            });
        }));
        const products = [...totals.values()].sort((a, b) => a.name.localeCompare(b.name, 'id'));
        return {
            products,
            totalCost,
            hasCost: hasAnyCost && !hasMissingCost,
            hasMissingCost
        };
    }

    function getCurrentSessions() {
        return activeSession ? [activeSession] : [];
    }

    async function renderEverything() {
        const sessions = await readAllSessions();
        renderProductCatalog(sessions);
        renderHistory(sessions);
        renderActiveSession(sessions);
        updateSyncBadge(sessions);
    }

    function renderProductCatalog(sessions) {
        const productsByName = new Map();
        const allMasterNames = new Set(productCatalog.map((product) => product.name.toLocaleLowerCase('id')));
        productCatalog.filter((product) => product.active).forEach((product) => {
            productsByName.set(product.name.toLocaleLowerCase('id'), product);
        });
        pendingProductChanges.forEach((product) => {
            const key = product.name.toLocaleLowerCase('id');
            allMasterNames.add(key);
            if (!productsByName.has(key) && product.active) {
                productsByName.set(key, { ...product, pending: true });
            }
        });
        sessions.forEach((session) => (session.batches || []).forEach((batch) => {
            (batch.items || []).forEach((item) => {
                const name = item.name && item.name.trim();
                if (!name) return;
                const key = name.toLocaleLowerCase('id');
                if (!allMasterNames.has(key) && !productsByName.has(key)) {
                    productsByName.set(key, {
                        name,
                        category: CATEGORIES.includes(item.category) ? item.category : 'Pupuk',
                        unit: UNITS.includes(item.unit) ? item.unit : 'ml',
                        packageSize: toNumber(item.packageSize),
                        packagePrice: toNumber(item.packagePrice),
                        nutrients: item.nutrients || {},
                        density: toNumber(item.density),
                        active: true,
                        updatedAt: 0
                    });
                }
            });
        }));
        availableProducts = [...productsByName.values()].sort((a, b) => a.name.localeCompare(b.name, 'id'));
        $('#productCatalog').innerHTML = availableProducts
            .map((product) => `<option value="${escapeHtml(product.name)}"></option>`).join('');
        $('#productRows').querySelectorAll('.product-row[data-has-plan="true"]').forEach((row) => {
            if (row.querySelector('.package-size').value || row.querySelector('.package-price').value) return;
            const name = row.querySelector('.product-name').value.trim().toLocaleLowerCase('id');
            const product = availableProducts.find((item) => item.name.toLocaleLowerCase('id') === name);
            if (product && product.unit === row.querySelector('.product-unit').value) applyProductDefaults(row);
        });
        renderProductManager();
    }

    function renderProductManager() {
        const select = $('#masterProductSelect');
        const previous = select.value;
        const listedProducts = new Map(productCatalog.map((product) => [product.name.toLocaleLowerCase('id'), product]));
        pendingProductChanges.forEach((product) => listedProducts.set(product.name.toLocaleLowerCase('id'), { ...product, pending: true }));
        select.innerHTML = '<option value="">＋ Produk baru</option>' + [...listedProducts.values()]
            .sort((a, b) => a.name.localeCompare(b.name, 'id'))
            .map((product) => `<option value="${escapeHtml(product.name)}">${escapeHtml(product.name)}${product.pending ? ' (tertunda)' : product.active ? '' : ' (nonaktif)'}</option>`)
            .join('');
        if (listedProducts.has(String(previous).toLocaleLowerCase('id'))) {
            select.value = previous;
        } else {
            select.value = '';
        }
    }

    function selectMasterProduct(name) {
        const key = String(name || '').toLocaleLowerCase('id');
        const product = pendingProductChanges.find((item) => item.name.toLocaleLowerCase('id') === key)
            || productCatalog.find((item) => item.name.toLocaleLowerCase('id') === key);
        const isNew = !product;
        $('#masterNameInput').readOnly = !isNew;
        $('#masterNameInput').value = product ? product.name : '';
        $('#masterCategoryInput').value = product ? product.category : 'Pupuk';
        $('#masterUnitInput').value = product ? product.unit : 'ml';
        $('#masterPackageSizeInput').value = product && product.packageSize ? product.packageSize : '';
        $('#masterPackagePriceInput').value = product && product.packagePrice ? product.packagePrice : '';
        document.querySelectorAll('[data-master-nutrient]').forEach((input) => {
            input.value = product && product.nutrients && product.nutrients[input.dataset.masterNutrient] != null ? product.nutrients[input.dataset.masterNutrient] : '';
        });
        $('#masterDensityInput').value = product && product.density ? product.density : '';
        $('#masterActiveIngredientInput').value = product ? product.activeIngredient || '' : '';
        $('#masterActiveIngredientContentInput').value = product && product.activeIngredientContent ? product.activeIngredientContent : '';
        $('#masterActiveIngredientUnitInput').value = product ? product.activeIngredientUnit || '' : '';
        $('#masterActiveInput').value = product ? String(product.active !== false) : 'true';
        $('#productMasterStatus').textContent = product
            ? `Harga terakhir tersimpan: ${product.packagePrice ? formatRupiah(product.packagePrice) : 'belum diatur'}${product.updatedAt ? ` · ${new Date(product.updatedAt).toLocaleString('id-ID')}` : ''}.`
            : 'Isi detail produk baru. Data akan disimpan lokal dan menunggu sinkron bila offline.';
    }

    function startNewMasterProduct() {
        $('#masterProductSelect').value = '';
        selectMasterProduct('');
        $('#masterNameInput').focus();
    }

    async function saveMasterProduct() {
        const name = $('#masterNameInput').value.trim();
        const category = $('#masterCategoryInput').value;
        const unit = $('#masterUnitInput').value;
        const packageSize = toNumber($('#masterPackageSizeInput').value);
        const packagePrice = toNumber($('#masterPackagePriceInput').value);
        const nutrients = Object.fromEntries([...document.querySelectorAll('[data-master-nutrient]')]
            .map((input) => [input.dataset.masterNutrient, toNumber(input.value)])
            .filter(([, value]) => value > 0));
        const density = toNumber($('#masterDensityInput').value);
        const activeIngredient = $('#masterActiveIngredientInput').value.trim();
        const activeIngredientContent = toNumber($('#masterActiveIngredientContentInput').value);
        const activeIngredientUnit = $('#masterActiveIngredientUnitInput').value;
        const active = $('#masterActiveInput').value === 'true';
        const numericFields = [
            ['isi kemasan', $('#masterPackageSizeInput').value],
            ['harga kemasan', $('#masterPackagePriceInput').value],
            ['densitas', $('#masterDensityInput').value],
            ['kadar bahan aktif', $('#masterActiveIngredientContentInput').value],
            ...[...document.querySelectorAll('[data-master-nutrient]')]
                .map((input) => [`hara ${input.dataset.masterNutrient}`, input.value])
        ];
        const invalidNumericField = numericFields.find(([label, raw]) => {
            if (!String(raw).trim()) return false;
            const value = Number(String(raw).trim().replace(',', '.'));
            if (!Number.isFinite(value) || value < 0) return true;
            return label.startsWith('hara ') && value > 100;
        });
        if (invalidNumericField) {
            const message = invalidNumericField[0].startsWith('hara ')
                ? `Nilai ${invalidNumericField[0]} harus 0–100% sesuai label produk.`
                : `Nilai ${invalidNumericField[0]} harus berupa angka nol atau lebih.`;
            setStatus($('#productMasterStatus'), message, 'error');
            return;
        }
        if (activeIngredientContent > 0 && !activeIngredientUnit) {
            setStatus($('#productMasterStatus'), 'Pilih satuan kadar bahan aktif sesuai label produk.', 'error');
            return;
        }
        const existing = productCatalog.find((product) => product.name.toLocaleLowerCase('id') === name.toLocaleLowerCase('id'));
        if (!name || name.length > 100 || !CATEGORIES.includes(category) || !UNITS.includes(unit)) {
            setStatus($('#productMasterStatus'), 'Isi nama, kategori, dan satuan produk yang valid.', 'error');
            return;
        }
        if (packagePrice > 0 && packageSize <= 0) {
            setStatus($('#productMasterStatus'), 'Isi ukuran kemasan untuk menghitung biaya dari harga kemasan.', 'error');
            return;
        }
        if ($('#masterProductSelect').value && existing && name !== existing.name) {
            setStatus($('#productMasterStatus'), 'Nama produk yang sudah ada tidak dapat diubah; buat produk baru atau nonaktifkan nama lama.', 'error');
            return;
        }
        const product = {
            name: existing ? existing.name : name,
            category,
            unit,
            packageSize: packageSize || 0,
            packagePrice: packagePrice || 0,
            nutrients,
            density: density || null,
            activeIngredient,
            activeIngredientContent: activeIngredientContent || null,
            activeIngredientUnit,
            active,
            updatedAt: Date.now()
        };
        try {
            const productKey = product.name.toLocaleLowerCase('id');
            pendingProductChanges = pendingProductChanges.filter((item) => item.name.toLocaleLowerCase('id') !== productKey);
            pendingProductChanges.push(product);
            saveProductState();
            $('#masterProductSelect').value = product.name;
            renderProductCatalog(await readAllSessions());
            $('#masterProductSelect').value = product.name;
            selectMasterProduct(product.name);
            setStatus($('#productMasterStatus'), `Perubahan ${product.name} tersimpan lokal dan menunggu sinkron. Saat offline, harga master lama tetap dipakai.`, 'success');
            syncCloud(false);
        } catch (error) {
            console.error('Perubahan Master Produk gagal disimpan:', error);
            setStatus($('#productMasterStatus'), `Gagal menyimpan produk: ${error.message}`, 'error');
        }
    }

    function renderHistory(sessions) {
        const sorted = sessions.slice().sort((a, b) => `${b.date || ''}${b.createdAt || 0}`.localeCompare(`${a.date || ''}${a.createdAt || 0}`));
        $('#historyList').replaceChildren();
        if (!sorted.length) {
            $('#historyList').textContent = 'Belum ada catatan tersimpan di perangkat.';
            return;
        }
        sorted.forEach((session) => {
            const item = document.createElement('div');
            item.className = 'history-item';
            const text = document.createElement('div');
            text.innerHTML = `<strong>${escapeHtml(session.land || 'Tanpa nama lahan')}</strong><br><span class="hint">${escapeHtml(session.date || '')} · ${escapeHtml(methodLabel(session))} · ${(session.batches || []).length} batch</span>`;
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = activeSession && activeSession.id === session.id ? 'Aktif' : 'Buka';
            button.disabled = Boolean(activeSession && activeSession.id === session.id);
            button.addEventListener('click', () => loadSession(session));
            const actions = document.createElement('div');
            actions.className = 'history-actions';
            const deleteButton = document.createElement('button');
            deleteButton.type = 'button';
            deleteButton.className = 'danger-button';
            deleteButton.textContent = 'Hapus sesi';
            deleteButton.setAttribute('aria-label', `Hapus sesi ${labelForSession(session)}`);
            deleteButton.addEventListener('click', () => removeSession(session));
            actions.append(button, deleteButton);
            item.append(text, actions);
            $('#historyList').appendChild(item);
        });
    }

    function renderActiveSession(sessions = []) {
        const panel = $('#summaryPanel');
        const batchPanel = $('#batchPanel');
        if (!activeSession) {
            panel.hidden = true;
            batchPanel.hidden = false;
            $('#saveSessionBtn').hidden = true;
            const method = $('#methodInput').value;
            $('#batchTitle').textContent = method === 'spray'
                ? 'Spray: hitung dosis dan catat aktual'
                : method === 'kocor'
                    ? 'Kocor: rencana formula dan pemakaian aktual'
                    : 'Tabur: acuan formula dan jumlah aktual';
            $('#saveBatchBtn').textContent = 'Konfirmasi pemakaian pertama';
            return;
        }
        $('#saveSessionBtn').hidden = false;
        $('#batchTitle').textContent = activeSession.method === 'spray'
            ? 'Tambah batch Spray'
            : activeSession.method === 'kocor'
                ? 'Tambah batch Kocor'
                : 'Tambah batch Tabur';
        $('#saveBatchBtn').textContent = 'Konfirmasi pemakaian batch';
        panel.hidden = false;
        const aggregate = aggregateItems(getCurrentSessions());
        const totalWater = activeSession.batches.reduce((sum, batch) => sum + (Number(batch.waterTotal) || 0), 0);
        const plantCount = toNumber(activeSession.plantCount);
        const costPerPlant = aggregate.hasCost && plantCount > 0 ? aggregate.totalCost / plantCount : null;
        const costPerLiter = aggregate.hasCost && totalWater > 0 ? aggregate.totalCost / totalWater : null;
        const waterPerPlantMl = totalWater > 0 && plantCount > 0 ? totalWater * 1000 / plantCount : null;
        const costPerArea = aggregate.hasCost && Number(activeSession.areaM2) > 0
            ? aggregate.totalCost / Number(activeSession.areaM2)
            : null;
        const costPerPoint = aggregate.hasCost && Number(activeSession.applicationPoints) > 0
            ? aggregate.totalCost / Number(activeSession.applicationPoints)
            : null;
        const actualNutrientSummary = renderNutrientSummary(
            getNutrientSummary(activeSession.batches.flatMap((batch) => batch.items || []), false),
            plantCount,
            'Unsur hara aktual'
        );
        const chips = [
            waterPerPlantMl != null && activeSession.method === 'spray'
                ? '<div class="total-chip"><strong>' + formatNumber(waterPerPlantMl) + ' ml/tanaman</strong> rata-rata air tercatat</div>' : '',
            `<div class="total-chip"><strong>${activeSession.batches.length}</strong> batch</div>`,
            ['spray', 'kocor'].includes(activeSession.method) ? `<div class="total-chip"><strong>${formatNumber(totalWater)} L</strong> total air tercatat</div>` : '',
            `<div class="total-chip"><strong>${aggregate.products.length}</strong> jenis produk</div>`,
            plantCount > 0 ? `<div class="total-chip"><strong>${formatNumber(plantCount, 0)}</strong> tanaman terlayani</div>` : '',
            activeSession.areaM2 ? `<div class="total-chip"><strong>${formatNumber(activeSession.areaM2)} m²</strong> luas Tabur</div>` : '',
            activeSession.applicationPoints ? `<div class="total-chip"><strong>${formatNumber(activeSession.applicationPoints, 0)}</strong> titik/lubang</div>` : '',
            aggregate.hasCost ? `<div class="total-chip"><strong>${formatRupiah(aggregate.totalCost)}</strong> biaya produk</div>` : '',
            aggregate.hasMissingCost ? '<div class="total-chip"><strong>Belum lengkap</strong> harga produk</div>' : '',
            costPerLiter != null ? `<div class="total-chip"><strong>${formatRupiahPrecise(costPerLiter)}</strong> biaya produk/L</div>` : '',
            costPerPlant != null ? `<div class="total-chip"><strong>${formatRupiahPrecise(costPerPlant)}</strong> biaya produk/tanaman</div>` : '',
            costPerArea != null ? `<div class="total-chip"><strong>${formatRupiahPrecise(costPerArea)}</strong> biaya produk/m²</div>` : '',
            costPerPoint != null ? `<div class="total-chip"><strong>${formatRupiahPrecise(costPerPoint)}</strong> biaya produk/titik</div>` : ''
        ].filter(Boolean).join('');
        const productRows = aggregate.products.length
            ? `<ul>${aggregate.products.map((item) => {
                const plantDose = plantCount > 0 && activeSession.method === 'spray'
                    ? ` · ${displayQuantity(item.quantity / plantCount, item.group)}/tanaman` : '';
                const interval = previousSprayInterval(activeSession, item.name, sessions);
                const intervalText = interval != null ? ` · ${interval} hari dari spray sebelumnya` : '';
                const itemCostText = item.hasMissingCost
                    ? ' · biaya belum lengkap'
                    : item.hasCost ? ` · ${formatRupiah(item.cost)}` : '';
                return `<li>${escapeHtml(item.name)} (${escapeHtml(item.category)}) — ${displayQuantity(item.quantity, item.group)}${plantDose}${itemCostText}${intervalText}</li>`;
            }).join('')}</ul>`
            : '<p>Belum ada batch terkonfirmasi.</p>';
        $('#sessionSummary').innerHTML = `
            <strong>${escapeHtml(activeSession.land)}</strong> · ${escapeHtml(activeSession.date)}<br>
            <span class="hint">${escapeHtml(methodLabel(activeSession))}${activeSession.note ? ` · ${escapeHtml(activeSession.note)}` : ''}</span>
            <div class="summary-totals">${chips}</div>
            <strong>Total pemakaian aktual per produk</strong>${productRows}`;
        if (actualNutrientSummary) $('#sessionSummary').insertAdjacentHTML('beforeend', actualNutrientSummary);
        $('#batchList').replaceChildren();
        if (!activeSession.batches.length) {
            $('#batchList').textContent = 'Belum ada batch terkonfirmasi.';
            return;
        }
        activeSession.batches.forEach((batch, index) => {
            const card = document.createElement('article');
            card.className = 'batch-card';
            const waterText = batch.waterTotal ? ` · Air ${formatNumber(batch.waterTotal)} L` : '';
            const plannedWaterText = batch.estimate && Number(batch.estimate.waterTotalL) > 0
                ? ` · Rencana ${formatNumber(batch.estimate.waterTotalL)} L`
                : '';
            const itemList = (batch.items || []).map((item) =>
                `<li>${escapeHtml(item.name)} (${escapeHtml(item.category || 'Lainnya')}) — aktual ${formatNumber(item.quantity)} ${escapeHtml(item.unit)}${item.plannedQuantity != null ? ` · rencana ${formatNumber(item.plannedQuantity)} ${escapeHtml(item.unit)}` : ''}${item.cost != null ? ` · ${formatRupiah(item.cost)}` : ''}</li>`
            ).join('');
            card.innerHTML = `<div class="section-heading"><strong>Batch ${index + 1}${batch.repeats > 1 ? ` · ${batch.repeats}×` : ''}${plannedWaterText}${waterText}</strong><button type="button" class="danger" data-remove-batch="${escapeHtml(batch.id)}">Hapus</button></div><ul>${itemList}</ul>`;
            const activeIngredientLines = (batch.items || []).filter((item) => item.activeIngredient)
                .map((item) => '<li>' + escapeHtml(item.name) + ': ' + escapeHtml(item.activeIngredient) +
                    (item.activeIngredientContent != null && item.activeIngredientUnit
                        ? ' · ' + formatNumber(item.activeIngredientContent) + ' ' + escapeHtml(item.activeIngredientUnit) : '') + '</li>').join('');
            if (activeIngredientLines) card.insertAdjacentHTML('beforeend', '<strong>Snapshot bahan aktif</strong><ul>' + activeIngredientLines + '</ul>');
            const costComparisons = (batch.items || []).filter((item) => item.plannedCost != null && item.cost != null)
                .map((item) => '<li>' + escapeHtml(item.name) + ': rencana ' + formatRupiah(item.plannedCost) +
                    ', aktual ' + formatRupiah(item.cost) + ', selisih ' +
                    formatRupiah(Number(item.cost) - Number(item.plannedCost)) + '</li>').join('');
            if (costComparisons) card.insertAdjacentHTML('beforeend', '<strong>Biaya rencana dan aktual</strong><ul>' + costComparisons + '</ul>');
            $('#batchList').appendChild(card);
        });
        $('#batchList').querySelectorAll('[data-remove-batch]').forEach((button) => {
            button.addEventListener('click', () => removeBatch(button.dataset.removeBatch));
        });
    }

    function updateSyncBadge(sessions) {
        const pending = sessions.filter((session) => (session.updatedAt || 0) > (session.syncedAt || 0)).length;
        $('#syncBadge').textContent = pending ? `${pending} sesi belum sinkron` : 'Tersinkron';
    }

    function summaryText(sessions, historySessions = sessions) {
        const lines = ['REKAP PEMAKAIAN PERTANIAN'];
        sessions.forEach((session) => {
            lines.push('', `Lahan: ${session.land}`, `Tanggal: ${session.date}`, `Metode: ${methodLabel(session)}`);
            if (session.plantCount) lines.push(`Tanaman terlayani: ${formatNumber(session.plantCount, 0)}`);
            if (session.areaM2) lines.push(`Luas Tabur: ${formatNumber(session.areaM2)} m²`);
            if (session.applicationPoints) lines.push(`Lubang/titik: ${formatNumber(session.applicationPoints, 0)}`);
            if (session.note) lines.push(`Catatan: ${session.note}`);
            (session.batches || []).forEach((batch, index) => {
                lines.push(`Batch ${index + 1}${batch.repeats > 1 ? ` (${batch.repeats}x racik)` : ''}${batch.waterTotal ? ` — ${formatNumber(batch.waterTotal)} L air` : ''}`);
                (batch.items || []).forEach((item) => lines.push(`- ${item.name} (${item.category || 'Lainnya'}): aktual ${formatNumber(item.quantity)} ${item.unit}${item.plannedQuantity != null ? `; rencana ${formatNumber(item.plannedQuantity)} ${item.unit}` : ''}${item.cost != null ? `; ${formatRupiah(item.cost)}` : ''}`));
            });
            const aggregate = aggregateItems([session]);
            lines.push('Total sesi per produk:');
            aggregate.products.forEach((item) => {
                const interval = previousSprayInterval(session, item.name, historySessions);
                const itemCostText = item.hasMissingCost
                    ? '; biaya belum lengkap'
                    : item.hasCost ? `; ${formatRupiah(item.cost)}` : '';
                lines.push(`- ${item.name} (${item.category}): ${displayQuantity(item.quantity, item.group)}${session.method === 'spray' && session.plantCount ? `; ${displayQuantity(item.quantity / session.plantCount, item.group)}/tanaman` : ''}${itemCostText}${session.method === 'spray' && interval != null ? `; interval ${interval} hari` : ''}`);
            });
            if (aggregate.hasCost) {
                const metrics = [`Biaya produk: ${formatRupiah(aggregate.totalCost)}`];
                const water = (session.batches || []).reduce((sum, batch) => sum + (Number(batch.waterTotal) || 0), 0);
                if (water > 0) metrics.push(`biaya/L: ${formatRupiahPrecise(aggregate.totalCost / water)}`);
                if (session.plantCount) metrics.push(`biaya/tanaman: ${formatRupiahPrecise(aggregate.totalCost / session.plantCount)}`);
                if (session.areaM2) metrics.push(`biaya/m²: ${formatRupiahPrecise(aggregate.totalCost / session.areaM2)}`);
                if (session.applicationPoints) metrics.push(`biaya/titik: ${formatRupiahPrecise(aggregate.totalCost / session.applicationPoints)}`);
                lines.push(metrics.join('; '));
            } else if (aggregate.hasMissingCost) {
                lines.push('Biaya produk belum lengkap karena ada produk tanpa harga kemasan.');
            }
        });
        return lines.join('\n');
    }

    async function copySummary() {
        const history = await readAllSessions();
        const text = summaryText(getCurrentSessions(), history);
        if (!activeSession || !activeSession.batches.length) {
            showToast('Belum ada batch untuk disalin.');
            return;
        }
        try {
            await navigator.clipboard.writeText(text);
            showToast('Rekap tersalin. Anda dapat menempelkannya ke Gemini.');
        } catch (error) {
            console.error('Clipboard tidak tersedia:', error);
            const area = document.createElement('textarea');
            area.value = text;
            document.body.appendChild(area);
            area.select();
            const copied = document.execCommand('copy');
            area.remove();
            if (copied) showToast('Rekap tersalin. Anda dapat menempelkannya ke Gemini.');
            else showToast('Gagal menyalin. Coba ekspor CSV.');
        }
    }

    async function saveSummaryImage() {
        if (!activeSession || !activeSession.batches.length) {
            showToast('Belum ada batch untuk dijadikan gambar.');
            return;
        }
        if (typeof window.html2canvas !== 'function') {
            showToast('Fitur gambar belum tersedia; hubungkan internet lalu muat ulang aplikasi.');
            return;
        }
        const capture = $('#captureArea');
        const history = await readAllSessions();
        capture.innerHTML = `<h2>REKAP PEMAKAIAN</h2><p><strong>Lahan:</strong> ${escapeHtml(activeSession.land)}<br><strong>Tanggal:</strong> ${escapeHtml(activeSession.date)}<br><strong>Metode:</strong> ${escapeHtml(methodLabel(activeSession))}</p><pre style="white-space:pre-wrap;font:14px/1.5 Segoe UI,Arial">${escapeHtml(summaryText([activeSession], history))}</pre>`;
        try {
            const canvas = await window.html2canvas(capture, { backgroundColor: '#ffffff', scale: 2 });
            const link = document.createElement('a');
            link.download = `aplikasi-${activeSession.date}-${activeSession.land.replace(/[^\w-]+/g, '-')}.png`;
            link.href = canvas.toDataURL('image/png');
            link.click();
        } catch (error) {
            console.error('Gambar rekap gagal dibuat:', error);
            showToast(`Gagal membuat gambar: ${error.message}`);
        }
    }

    function csvCell(value) {
        let text = String(value == null ? '' : value);
        if (/^[=+\-@]/.test(text)) text = `'${text}`;
        return `"${text.replace(/"/g, '""')}"`;
    }

    function exportCsv(sessions, historySessions = sessions) {
        const rows = [[
            'Sesi ID', 'Batch ID', 'Lahan', 'Tanggal', 'Metode', 'Teknik Tabur', 'Tanaman Terlayani', 'Luas Tabur (m2)', 'Lubang/Titik',
            'Nomor Batch', 'Jumlah Racik', 'Volume Air Rencana (L)', 'Volume Air Aktual (L)', 'Produk', 'Kategori',
            'Jumlah Rencana', 'Jumlah Aktual', 'Selisih Jumlah', 'Satuan', 'Dosis Acuan',
            'Acuan Air (L)', 'Ukuran Kemasan', 'Harga Kemasan (Rp)', 'Biaya Rencana (Rp)', 'Biaya Aktual (Rp)',
            'Pemakaian per Tanaman', 'Biaya per Tanaman (Rp)', 'Interval Spray Sebelumnya (hari)', 'Catatan',
            'Basis Dosis Tabur', 'Dosis Campuran Tabur Acuan', 'Snapshot Analisis Hara JSON', 'Densitas Snapshot (g/ml)',
            'Snapshot Bahan Aktif', 'Snapshot Kadar Bahan Aktif', 'Snapshot Satuan Kadar Bahan Aktif'
        ]];
        sessions.forEach((session) => (session.batches || []).forEach((batch, index) => {
            (batch.items || []).forEach((item) => {
                const plants = toNumber(session.plantCount);
                const interval = previousSprayInterval(session, item.name, historySessions);
                rows.push([
                    session.id, batch.id, session.land, session.date, methodLabel(session),
                    session.method === 'tabur' ? (TABUR_TECHNIQUES[session.technique] || '') : '',
                    plants || '', session.areaM2 || '', session.applicationPoints || '',
                    index + 1, batch.repeats || 1, batch.estimate && batch.estimate.waterTotalL || '',
                    batch.waterTotal || '', item.name, item.category || 'Lainnya',
                    item.plannedQuantity == null ? '' : item.plannedQuantity,
                    item.quantity,
                    item.plannedQuantity == null ? '' : Number((item.quantity - item.plannedQuantity).toFixed(6)),
                    item.unit,
                    item.dose || '', item.basisL || '', item.packageSize || '', item.packagePrice || '',
                    item.plannedCost == null ? '' : item.plannedCost,
                    item.cost == null ? '' : item.cost,
                    plants > 0 && session.method === 'spray' ? Number((item.quantity / plants).toFixed(6)) : '',
                    plants > 0 && item.cost != null ? Number((item.cost / plants).toFixed(2)) : '',
                    session.method === 'spray' && interval != null ? interval : '',
                    session.note || '', session.taburDoseBasis || '', session.taburDoseRate || '',
                    JSON.stringify(item.nutrients || {}), item.density || '',
                    item.activeIngredient || '', item.activeIngredientContent || '', item.activeIngredientUnit || ''
                ]);
            });
        }));
        const csv = '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `catatan-aplikasi-${todayLocal()}.csv`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    }

    async function exportAllCsv() {
        try {
            const sessions = await readAllSessions();
            if (!sessions.length) return showToast('Belum ada data untuk diekspor.');
            exportCsv(sessions, sessions);
        } catch (error) {
            console.error('Ekspor CSV gagal:', error);
            showToast(`Gagal mengekspor: ${error.message}`);
        }
    }

    async function backupJson() {
        try {
            const sessions = await readAllSessions();
            const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), sessions }, null, 2)], {
                type: 'application/json'
            });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = `backup-clipsmart-${todayLocal()}.json`;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 2000);
        } catch (error) {
            console.error('Backup lokal gagal:', error);
            showToast(`Gagal membuat backup: ${error.message}`);
        }
    }

    async function restoreJson(file) {
        try {
            const parsed = JSON.parse(await file.text());
            const sessions = Array.isArray(parsed) ? parsed : parsed.sessions;
            if (!Array.isArray(sessions) || sessions.some((session) => !session || typeof session.id !== 'string' || !Array.isArray(session.batches))) {
                throw new Error('Format backup tidak dikenali.');
            }
            if (!window.confirm(`Pulihkan ${sessions.length} sesi? Data dengan ID sama akan diperbarui jika backup lebih baru.`)) return;
            const existing = await readAllSessions();
            const byId = new Map(existing.map((session) => [session.id, session]));
            sessions.forEach((session) => {
                const old = byId.get(session.id);
                if (!old || (session.updatedAt || 0) > (old.updatedAt || 0)) byId.set(session.id, session);
            });
            await saveAllSessions([...byId.values()]);
            await renderEverything();
            showToast('Backup dipulihkan.');
            syncCloud(false);
        } catch (error) {
            console.error('Pemulihan backup gagal:', error);
            showToast(`Backup gagal dipulihkan: ${error.message}`);
        } finally {
            $('#restoreInput').value = '';
        }
    }

    async function syncCloud(manual) {
        if (syncing) return;
        const settings = getSettings();
        if (!settings.url || !settings.pin) {
            if (manual) setStatus($('#syncStatus'), 'Isi URL Apps Script dan PIN terlebih dahulu.', 'error');
            return;
        }
        if (!navigator.onLine) {
            setStatus($('#syncStatus'), 'Offline. Catatan tersimpan di perangkat dan menunggu koneksi.', 'error');
            return;
        }
        syncing = true;
        setStatus($('#syncStatus'), 'Menyinkronkan data...', '');
        try {
            const sessions = await readAllSessions();
            const state = getSyncState();
            const pendingDeletes = getPendingSessionDeletes();
            const response = await fetch(settings.url, {
                method: 'POST',
                body: JSON.stringify({
                    pin: settings.pin,
                    since: Number(state.since) || 0,
                    records: sessions.filter((session) => (session.updatedAt || 0) > (session.syncedAt || 0)),
                    deletes: pendingDeletes,
                    products: pendingProductChanges
                })
            });
            if (!response.ok) throw new Error(`Server membalas HTTP ${response.status}.`);
            const result = await response.json();
            if (!result || result.ok !== true) throw new Error(result && result.error ? result.error : 'Respons sinkronisasi tidak valid.');
            if (pendingDeletes.length && !Array.isArray(result.acceptedDeletes)) {
                throw new Error('Apps Script belum mendukung penghapusan sesi dari aplikasi. Perbarui Code.gs dan deploy versi terbaru.');
            }
            if (Array.isArray(result.acceptedDeletes)) {
                const acceptedDeletes = new Set(result.acceptedDeletes.map(String));
                if (pendingDeletes.some((id) => !acceptedDeletes.has(id))) {
                    throw new Error('Sebagian penghapusan sesi belum dikonfirmasi Sheet. Antrean tetap tersimpan untuk dicoba lagi.');
                }
                savePendingSessionDeletes(pendingDeletes.filter((id) => !acceptedDeletes.has(id)));
            }
            let catalogMessage = '';
            let productConflictNames = [];
            if (Array.isArray(result.products)) {
                const remoteProducts = normalizeProductCatalog(result.products);
                const acceptedProductNames = Array.isArray(result.acceptedProductNames)
                    ? new Set(result.acceptedProductNames.map((name) => String(name).toLocaleLowerCase('id')))
                    : null;
                productConflictNames = Array.isArray(result.productConflicts)
                    ? result.productConflicts.map((product) => product.name).filter(Boolean)
                    : [];
                const conflictNames = new Set(productConflictNames.map((name) => String(name).toLocaleLowerCase('id')));
                if (acceptedProductNames) {
                    pendingProductChanges = pendingProductChanges.filter((product) => {
                        const key = product.name.toLocaleLowerCase('id');
                        return !acceptedProductNames.has(key) && !conflictNames.has(key);
                    });
                }
                productCatalog = remoteProducts;
                saveProductState();
                if (!acceptedProductNames && pendingProductChanges.length) {
                    catalogMessage = ' Edit Master Produk belum didukung Apps Script; perbarui Code.gs dan deploy ulang.';
                } else {
                    catalogMessage = ' Master Produk diperbarui.';
                }
            } else {
                catalogMessage = ' Master Produk belum tersedia dari Apps Script; perbarui Code.gs dan deploy ulang.';
            }
            const localById = new Map(sessions.map((session) => [session.id, session]));
            const remote = Array.isArray(result.records) ? result.records : [];
            for (const cloudSession of remote) {
                if (!cloudSession || typeof cloudSession.id !== 'string') continue;
                if (cloudSession.deleted === true) {
                    await deleteSessionFromDb(cloudSession.id);
                    localById.delete(cloudSession.id);
                    if (activeSession && activeSession.id === cloudSession.id) clearActiveSessionAfterRemoteDeletion();
                    continue;
                }
                if (!Array.isArray(cloudSession.batches)) continue;
                const local = localById.get(cloudSession.id);
                if (!local || (cloudSession.updatedAt || 0) > (local.updatedAt || 0)) {
                    cloudSession.syncedAt = cloudSession.updatedAt || Date.now();
                    await writeSession(cloudSession);
                    localById.set(cloudSession.id, cloudSession);
                } else if ((local.updatedAt || 0) >= (cloudSession.updatedAt || 0)) {
                    local.syncedAt = local.updatedAt;
                    await writeSession(local);
                }
            }
            const accepted = new Set((result.acceptedIds || []).map(String));
            for (const local of localById.values()) {
                if (accepted.has(local.id)) {
                    local.syncedAt = local.updatedAt;
                    await writeSession(local);
                }
            }
            saveSyncState({ since: Number(result.now) || Date.now() });
            if (activeSession) activeSession = localById.get(activeSession.id) || activeSession;
            const conflictMessage = productConflictNames.length
                ? ` Konflik harga untuk: ${productConflictNames.join(', ')}; nilai Sheet dipakai.`
                : '';
            setStatus($('#syncStatus'), `Sinkron berhasil. ${localById.size} sesi tersimpan/tersedia di Sheets.${catalogMessage}${conflictMessage}`, productConflictNames.length ? 'error' : 'success');
            if (productConflictNames.length) {
                setStatus($('#productMasterStatus'), `Perubahan ditolak karena Master Produk lebih baru di Sheet: ${productConflictNames.join(', ')}. Pilih ulang dan simpan jika memang ingin mengganti harga.`, 'error');
            } else if (pendingProductChanges.length) {
                setStatus($('#productMasterStatus'), `${pendingProductChanges.length} perubahan Master Produk masih menunggu dukungan Apps Script terbaru.`, 'error');
            } else {
                setStatus($('#productMasterStatus'), 'Master Produk tersinkron dengan Sheet.', 'success');
            }
            await renderEverything();
        } catch (error) {
            console.error('Sinkronisasi gagal:', error);
            setStatus($('#syncStatus'), `Sinkronisasi gagal: ${error.message}. Data lokal tetap tersimpan.`, 'error');
        } finally {
            syncing = false;
        }
    }

    function labelForSession(session) {
        return `${session.land || 'Tanpa nama lahan'} tanggal ${session.date || ''}`;
    }

    function loadDraft() {
        try {
            const raw = localStorage.getItem(DRAFT_KEY);
            if (!raw) return null;
            const draft = JSON.parse(raw);
            return draft && Array.isArray(draft.items) ? draft : null;
        } catch (error) {
            console.error('Racikan yang diteruskan tidak dapat dibaca:', error);
            return null;
        }
    }

    async function initialize() {
        if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
            navigator.serviceWorker.register('./sw.js').catch((error) => {
                console.error('Service worker gagal didaftarkan dari halaman catatan:', error);
                setStatus($('#syncStatus'), 'Cache offline belum aktif. Periksa koneksi lalu muat ulang aplikasi.', 'error');
            });
        }
        productCatalog = loadProductCatalog();
        pendingProductChanges = loadPendingProductChanges();
        const settings = getSettings();
        $('#scriptUrlInput').value = settings.url || '';
        $('#pinInput').value = settings.pin || '';
        $('#dateInput').value = todayLocal();
        pendingDraft = loadDraft();
        if (pendingDraft) {
            if (METHODS[pendingDraft.method]) {
                $('#methodInput').value = pendingDraft.method;
            }
            if (pendingDraft.method === 'tabur' && TABUR_TECHNIQUES[pendingDraft.technique]) {
                $('#taburTechniqueInput').value = pendingDraft.technique;
            }
            $('#methodInput').disabled = true;
            $('#plantCountInput').value = pendingDraft.plantCount || '';
            $('#areaM2Input').value = pendingDraft.areaM2 || '';
            $('#applicationPointsInput').value = pendingDraft.applicationPoints || '';
            if (pendingDraft.estimate && pendingDraft.estimate.doseBasis === 'm2') {
                $('#taburAreaDoseInput').value = pendingDraft.estimate.doseRate || '';
            } else if (pendingDraft.estimate && pendingDraft.estimate.doseBasis === 'point') {
                $('#taburPointDoseInput').value = pendingDraft.estimate.doseRate || '';
            }
            $('#waterInput').value = pendingDraft.waterL || '';
            $('#productRows').replaceChildren();
            (pendingDraft.items || []).forEach((item) => addProductRow({
                name: item.name,
                qty: item.quantity,
                plannedQuantity: item.plannedQuantity == null ? item.quantity : item.plannedQuantity,
                plannedCost: item.plannedCost == null ? item.cost : item.plannedCost,
                unit: item.unit || 'g',
                category: item.category || 'Pupuk',
                dose: item.dose || '',
                basisL: item.basisL || '',
                packageSize: item.packageSize || '',
                packagePrice: item.packagePrice || '',
                nutrients: item.nutrients || {},
                density: item.density || null,
                activeIngredient: item.activeIngredient || '',
                activeIngredientContent: item.activeIngredientContent || null,
                activeIngredientUnit: item.activeIngredientUnit || '',
                compositionRatio: item.compositionRatio || ''
            }));
            renderDraftEstimate(pendingDraft);
            setStatus($('#sessionStatus'), 'Racikan diteruskan sebagai draf. Isi label lahan dan periksa produk sebelum mengonfirmasi.', '');
            showToast('Racikan pupuk dibawa sebagai draf; tinjau sebelum konfirmasi pemakaian.');
        } else {
            renderDraftEstimate(null);
            resetBatchForm();
        }
        $('#batchPanel').hidden = false;
        await renderEverything();
        const syncState = getSyncState();
        if (syncState.since) setStatus($('#syncStatus'), 'Pengaturan sinkron tersedia. Tekan Sinkron sekarang untuk memperbarui data.', '');

        $('#newSessionBtn').addEventListener('click', () => {
            const hasEntry = Boolean(activeSession || pendingDraft || $('#landInput').value.trim()
                || $('#noteInput').value.trim() || $('#productRows .product-name')?.value.trim()
                || toNumber($('#waterInput').value));
            if (hasEntry && !window.confirm('Mulai sesi baru? Isian atau draf yang belum dikonfirmasi akan dikosongkan. Aktivitas yang sudah dikonfirmasi tetap tersimpan.')) return;
            activeSession = null;
            localStorage.removeItem(DRAFT_KEY);
            pendingDraft = null;
            $('#landInput').value = '';
            $('#dateInput').value = todayLocal();
            $('#methodInput').value = 'spray';
            $('#methodInput').disabled = false;
            $('#taburTechniqueInput').value = 'sebar';
            $('#plantCountInput').value = '';
            $('#areaM2Input').value = '';
            $('#applicationPointsInput').value = '';
            $('#taburAreaDoseInput').value = '';
            $('#taburPointDoseInput').value = '';
            $('#noteInput').value = '';
            renderDraftEstimate(null);
            updateMethodUI();
            $('#batchPanel').hidden = false;
            $('#summaryPanel').hidden = true;
            $('#saveSessionBtn').hidden = true;
            resetBatchForm();
            setStatus($('#sessionStatus'), 'Isi detail lahan, lalu masukkan produk dan konfirmasi pemakaian pertama.', '');
            $('#landInput').focus();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
        $('#saveSessionBtn').addEventListener('click', saveSessionDetails);
        $('#addBatchBtn').addEventListener('click', () => {
            resetBatchForm();
            $('#batchPanel').hidden = false;
            $('#batchPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        $('#addProductBtn').addEventListener('click', () => addProductRow());
        $('#saveBatchBtn').addEventListener('click', confirmBatch);
        $('#waterInput').addEventListener('input', () => {
            $('#productRows').querySelectorAll('.product-row').forEach(calculateProductRow);
        });
        document.querySelectorAll('[data-water-volume]').forEach((button) => {
            button.addEventListener('click', () => {
                $('#waterInput').value = button.dataset.waterVolume;
                $('#waterInput').dispatchEvent(new Event('input', { bubbles: true }));
            });
        });
        $('#methodInput').addEventListener('change', () => {
            const nextMethod = $('#methodInput').value;
            updateMethodUI();
            $('#productRows').querySelectorAll('.product-row').forEach(calculateProductRow);
        });
        ['areaM2Input', 'applicationPointsInput', 'taburAreaDoseInput', 'taburPointDoseInput'].forEach((id) => {
            $(`#${id}`).addEventListener('input', updateTaburEstimate);
            $(`#${id}`).addEventListener('change', updateTaburEstimate);
        });
        $('#taburTechniqueInput').addEventListener('change', () => {
            updateMethodUI();
            renderActiveSession();
        });
        $('#imageBtn').addEventListener('click', saveSummaryImage);
        $('#copyBtn').addEventListener('click', copySummary);
        $('#csvBtn').addEventListener('click', async () => {
            if (activeSession) exportCsv([activeSession], await readAllSessions());
        });
        $('#exportAllBtn').addEventListener('click', exportAllCsv);
        $('#saveSyncSettingsBtn').addEventListener('click', saveSettings);
        $('#masterProductSelect').addEventListener('change', (event) => selectMasterProduct(event.target.value));
        $('#newMasterProductBtn').addEventListener('click', startNewMasterProduct);
        $('#saveMasterProductBtn').addEventListener('click', saveMasterProduct);
        $('#syncBtn').addEventListener('click', () => {
            saveSettings();
            syncCloud(true);
        });
        $('#backupBtn').addEventListener('click', backupJson);
        $('#restoreInput').addEventListener('change', (event) => {
            if (event.target.files && event.target.files[0]) restoreJson(event.target.files[0]);
        });
        window.addEventListener('online', () => syncCloud(false));
        selectMasterProduct('');
        if (pendingProductChanges.length) {
            setStatus($('#productMasterStatus'), `${pendingProductChanges.length} perubahan Master Produk menunggu sinkron.`, '');
        }
        if (settings.url && settings.pin) syncCloud(false);
    }

    initialize().catch((error) => {
        console.error('Aplikasi catatan aplikasi gagal dimulai:', error);
        setStatus($('#sessionStatus'), `Aplikasi gagal dimulai: ${error.message}`, 'error');
    });
})();
