// Clipsmart field log: bind this script to the destination Google Sheet.
// Set the access PIN from the "Clipsmart" spreadsheet menu before deployment.
// Deploy as a Web App and paste its /exec URL and PIN into the app's sync settings.

const DATA_SHEET = '_data';
const PRODUCT_CATALOG_SHEET = 'Master Produk';
const PIN_PROPERTY = 'CLIPSMART_SYNC_PIN';
const PRODUCT_CATALOG_HEADERS = [
  'Nama Produk', 'Kategori', 'Satuan Default', 'Isi Kemasan Default',
  'Harga Kemasan Default (Rp)', 'Aktif', 'Bahan Aktif',
  'N (% b/b)', 'P2O5 (% b/b)', 'K2O (% b/b)', 'Kadar Bahan Aktif', 'Satuan Kadar Bahan Aktif',
  'Ca (% b/b)', 'Mg (% b/b)', 'S (% b/b)', 'Fe (% b/b)', 'Mn (% b/b)', 'Zn (% b/b)',
  'Cu (% b/b)', 'B (% b/b)', 'Mo (% b/b)', 'Densitas (g/ml)', 'Diubah pada'
];
const PRODUCT_CATEGORIES = ['Pupuk', 'Insektisida', 'Fungisida', 'Herbisida', 'Lainnya'];
const PRODUCT_UNITS = ['ml', 'L', 'g', 'kg', 'pcs'];
const NUTRIENT_KEYS = ['N', 'P2O5', 'K2O', 'Ca', 'Mg', 'S', 'Fe', 'Mn', 'Zn', 'Cu', 'B', 'Mo'];
const ACTIVITY_HEADERS = [
  'Sesi ID', 'Batch ID', 'Lahan', 'Tanggal', 'Jam Konfirmasi', 'Metode',
  'Teknik Tabur', 'Tanaman Terlayani', 'Nomor Batch', 'Jumlah Racik', 'Volume Air Total (L)', 'Kategori',
  'Produk', 'Jumlah per Racik', 'Jumlah Aktual', 'Satuan',
  'Dosis Acuan', 'Acuan Air (L)', 'Ukuran Kemasan', 'Harga Kemasan (Rp)',
  'Biaya Terpakai (Rp)', 'Pemakaian per Tanaman', 'Biaya per Tanaman (Rp)',
  'Interval Spray Sebelumnya (hari)', 'Catatan', 'Luas Tabur (m2)', 'Lubang/Titik',
  'Volume Air Rencana (L)', 'Jumlah Rencana', 'Selisih Jumlah', 'Biaya Rencana (Rp)', 'Selisih Biaya (Rp)',
  'Basis Dosis Tabur', 'Dosis Campuran Tabur Acuan', 'Snapshot Analisis Hara JSON', 'Densitas Snapshot (g/ml)',
  'Snapshot Bahan Aktif', 'Snapshot Kadar Bahan Aktif', 'Snapshot Satuan Kadar Bahan Aktif'
];
const SESSION_HEADERS = [
  'Sesi ID', 'Lahan', 'Tanggal', 'Metode', 'Teknik Tabur', 'Tanaman Terlayani',
  'Jumlah Batch', 'Total Air (L)', 'Jumlah Jenis Produk', 'Total Biaya Produk (Rp)',
  'Biaya Produk per Tanaman (Rp)', 'Catatan', 'Luas Tabur (m2)', 'Lubang/Titik',
  'Total Air Rencana (L)', 'Biaya Rencana (Rp)', 'Selisih Biaya (Rp)', 'Biaya Produk per Liter (Rp/L)',
  'Basis Dosis Tabur', 'Dosis Campuran Tabur Acuan', 'Biaya Produk per m2 (Rp/m2)',
  'Biaya Produk per Titik (Rp/titik)'
];
const LAND_HEADERS = [
  'Lahan', 'Bulan', 'Metode', 'Kategori', 'Produk', 'Satuan',
  'Total Pemakaian', 'Jumlah Batch', 'Total Biaya (Rp)'
];
const PRODUCT_HEADERS = [
  'Bulan', 'Lahan', 'Metode', 'Kategori', 'Produk', 'Satuan',
  'Total Pemakaian', 'Jumlah Catatan', 'Total Biaya (Rp)'
];

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Clipsmart')
    .addItem('Siapkan Master Produk', 'setupMasterProduct')
    .addItem('Atur PIN sinkronisasi', 'setSyncPin')
    .addItem('Bangun ulang rekap', 'rebuildReports')
    .addSeparator()
    .addItem('Hapus sesi terpilih (semua produk)', 'deleteSelectedSession')
    .addToUi();
}

function setupMasterProduct() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) {
    throw new Error('Skrip ini belum terikat ke Google Sheet. Buka Sheet tujuan, pilih Ekstensi > Apps Script, lalu tempel Code.gs di proyek tersebut.');
  }
  const sheet = getProductCatalogSheet(spreadsheet);
  SpreadsheetApp.getUi().alert(
    'Master Produk siap',
    `Kolom produk, bahan aktif, dan unsur hara sudah disiapkan pada tab "${sheet.getName()}". Isikan tiap produk pada barisnya sendiri.`,
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

function onEdit(event) {
  if (!event || !event.range) return;
  const sheet = event.range.getSheet();
  const column = event.range.getColumn();
  const firstRow = Math.max(2, event.range.getRow());
  const lastRow = event.range.getLastRow();
  if (sheet.getName() !== PRODUCT_CATALOG_SHEET || column > PRODUCT_CATALOG_HEADERS.length || lastRow < 2) return;
  const timestamps = [];
  for (let row = firstRow; row <= lastRow; row++) {
    timestamps.push([String(sheet.getRange(row, 1).getValue() || '').trim() ? new Date() : '']);
  }
  if (timestamps.some((row) => row[0])) {
    sheet.getRange(firstRow, 23, timestamps.length, 1).setValues(timestamps);
  }
}

function setSyncPin() {
  const ui = SpreadsheetApp.getUi();
  const response = ui.prompt(
    'Atur PIN sinkronisasi',
    'Masukkan PIN minimal 8 karakter. PIN tidak disimpan di source code.',
    ui.ButtonSet.OK_CANCEL
  );
  if (response.getSelectedButton() !== ui.Button.OK) return;
  const pin = response.getResponseText();
  if (!pin || pin.length < 8) {
    ui.alert('PIN harus minimal 8 karakter.');
    return;
  }
  PropertiesService.getScriptProperties().setProperty(PIN_PROPERTY, pin);
  ui.alert('PIN tersimpan di Script Properties. Masukkan PIN ini pada pengaturan aplikasi.');
}

function doGet() {
  return jsonOutput({ ok: true, service: 'Clipsmart field log' });
}

function doPost(event) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const body = JSON.parse(event.postData.contents || '{}');
    const expectedPin = PropertiesService.getScriptProperties().getProperty(PIN_PROPERTY);
    if (!expectedPin) return jsonOutput({ ok: false, error: 'PIN belum diatur pada spreadsheet.' });
    if (typeof body.pin !== 'string' || body.pin !== expectedPin) {
      return jsonOutput({ ok: false, error: 'PIN tidak sesuai.' });
    }

    const incoming = Array.isArray(body.records) ? body.records : [];
    if (incoming.length > 500) return jsonOutput({ ok: false, error: 'Maksimal 500 sesi per sinkronisasi.' });
    const requestedDeletes = Array.isArray(body.deletes) ? body.deletes : [];
    if (requestedDeletes.length > 500) return jsonOutput({ ok: false, error: 'Maksimal 500 penghapusan sesi per sinkronisasi.' });
    const incomingProducts = Array.isArray(body.products) ? body.products : [];
    if (incomingProducts.length > 500) return jsonOutput({ ok: false, error: 'Maksimal 500 perubahan master produk per sinkronisasi.' });

    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const dataSheet = getSheet(spreadsheet, DATA_SHEET, ['id', 'serverUpdatedAt', 'json']);
    const lastRow = dataSheet.getLastRow();
    const rows = lastRow > 1 ? dataSheet.getRange(2, 1, lastRow - 1, 3).getValues() : [];
    const indexById = Object.create(null);
    rows.forEach((row, index) => {
      if (row[0]) indexById[String(row[0])] = index;
    });

    const newestServerTime = rows.reduce((latest, row) => Math.max(latest, Number(row[1]) || 0), 0);
    const now = Math.max(Date.now(), newestServerTime + 1);
    const acceptedIds = [];
    const acceptedDeletes = [];
    const conflictRecords = [];
    let changed = false;
    requestedDeletes.forEach((rawId) => {
      if (typeof rawId !== 'string' || !rawId || rawId.length > 120) {
        throw new Error('ID sesi yang akan dihapus tidak valid.');
      }
      const index = indexById[rawId];
      if (index !== undefined) {
        const stored = JSON.parse(rows[index][2]);
        if (stored.deleted === true) {
          acceptedDeletes.push(rawId);
          return;
        }
        rows[index] = [rawId, now, JSON.stringify({
          id: rawId,
          deleted: true,
          deletedAt: now,
          updatedAt: now
        })];
      } else {
        indexById[rawId] = rows.length;
        rows.push([rawId, now, JSON.stringify({
          id: rawId,
          deleted: true,
          deletedAt: now,
          updatedAt: now
        })]);
      }
      acceptedDeletes.push(rawId);
      changed = true;
    });

    incoming.forEach((record) => {
      validateSession(record);
      const index = indexById[record.id];
      if (index === undefined) {
        indexById[record.id] = rows.length;
        rows.push([record.id, now, JSON.stringify(record)]);
        acceptedIds.push(record.id);
        changed = true;
        return;
      }

      const stored = JSON.parse(rows[index][2]);
      if (stored.deleted === true) {
        conflictRecords.push(stored);
        return;
      }
      if ((stored.updatedAt || 0) < (record.updatedAt || 0)) {
        rows[index] = [record.id, now, JSON.stringify(record)];
        acceptedIds.push(record.id);
        changed = true;
      } else if ((stored.updatedAt || 0) === (record.updatedAt || 0)) {
        acceptedIds.push(record.id);
      } else {
        conflictRecords.push(stored);
      }
    });

    if (changed) {
      dataSheet.getRange(2, 1, rows.length, 3).setValues(rows);
      rebuild(spreadsheet, rows);
    } else {
      ensureReportSheets(spreadsheet);
    }
    const productChanges = applyProductChanges(spreadsheet, incomingProducts);
    const products = getProductCatalog(spreadsheet);

    const since = Number(body.since) || 0;
    const changedRecords = rows
      .filter((row) => Number(row[1]) > since)
      .map((row) => JSON.parse(row[2]));
    const responseById = Object.create(null);
    changedRecords.concat(conflictRecords).forEach((record) => {
      responseById[record.id] = record;
    });
    return jsonOutput({
      ok: true,
      now: now,
      records: Object.keys(responseById).map((id) => responseById[id]),
      acceptedIds: acceptedIds,
      acceptedDeletes: acceptedDeletes,
      products: products,
      acceptedProductNames: productChanges.acceptedNames,
      productConflicts: productChanges.conflicts
    });
  } catch (error) {
    console.error(error);
    return jsonOutput({ ok: false, error: error && error.message ? error.message : 'Kesalahan server saat sinkronisasi.' });
  } finally {
    lock.releaseLock();
  }
}

function validateSession(record) {
  if (record && record.deleted === true) {
    throw new Error('Penanda penghapusan hanya dapat dibuat dari menu Clipsmart di Sheet.');
  }
  if (!record || typeof record.id !== 'string' || !record.id || record.id.length > 120) {
    throw new Error('ID sesi tidak valid.');
  }
  if (typeof record.land !== 'string' || !record.land.trim() || record.land.length > 80) {
    throw new Error('Nama/penanda lahan tidak valid.');
  }
  if (typeof record.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) {
    throw new Error('Tanggal sesi tidak valid.');
  }
  if (!['spray', 'kocor', 'tabur', 'tugal', 'pupuk_dasar', 'lainnya'].includes(record.method)) {
    throw new Error('Metode aplikasi tidak valid.');
  }
  if (record.plantCount != null && (!(Number(record.plantCount) > 0) || !Number.isInteger(Number(record.plantCount)))) {
    throw new Error('Jumlah tanaman harus bilangan bulat lebih dari nol.');
  }
  if (record.areaM2 != null && !(Number(record.areaM2) > 0)) {
    throw new Error('Luas Tabur harus lebih dari nol.');
  }
  if (record.applicationPoints != null
      && (!(Number(record.applicationPoints) > 0) || !Number.isInteger(Number(record.applicationPoints)))) {
    throw new Error('Jumlah lubang/titik harus bilangan bulat lebih dari nol.');
  }
  if (record.taburDoseRate != null && !(Number(record.taburDoseRate) > 0)) {
    throw new Error('Dosis acuan Tabur harus lebih dari nol.');
  }
  if (record.taburDoseBasis && !['m2', 'point'].includes(record.taburDoseBasis)) {
    throw new Error('Basis dosis Tabur tidak valid.');
  }
  if (!Array.isArray(record.batches) || record.batches.length > 500) {
    throw new Error('Data batch tidak valid.');
  }
  record.batches.forEach((batch) => {
    if (!batch || typeof batch.id !== 'string' || !Array.isArray(batch.items)) {
      throw new Error('Detail batch tidak valid.');
    }
    batch.items.forEach((item) => {
      if (!item || typeof item.name !== 'string' || !item.name.trim()
          || !(Number(item.quantity) > 0) || !['ml', 'L', 'g', 'kg', 'pcs'].includes(item.unit)) {
        throw new Error('Detail produk tidak valid.');
      }
      if (item.plannedQuantity != null && !(Number(item.plannedQuantity) > 0)) {
        throw new Error('Jumlah rencana produk tidak valid.');
      }
      if (item.plannedCost != null && (!(Number(item.plannedCost) >= 0) || !Number.isFinite(Number(item.plannedCost)))) {
        throw new Error('Biaya rencana produk tidak valid.');
      }
    });
    if (batch.estimate != null && (typeof batch.estimate !== 'object' || Array.isArray(batch.estimate))) {
      throw new Error('Rencana batch tidak valid.');
    }
    if (batch.estimate && batch.estimate.waterTotalL != null && !(Number(batch.estimate.waterTotalL) >= 0)) {
      throw new Error('Volume air rencana tidak valid.');
    }
  });
  if (JSON.stringify(record).length > 500000) throw new Error('Ukuran sesi terlalu besar.');
}

function rebuildReports() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const dataSheet = getSheet(spreadsheet, DATA_SHEET, ['id', 'serverUpdatedAt', 'json']);
  const lastRow = dataSheet.getLastRow();
  const rows = lastRow > 1 ? dataSheet.getRange(2, 1, lastRow - 1, 3).getValues() : [];
  rebuild(spreadsheet, rows);
  SpreadsheetApp.getUi().alert('Rekap aktivitas Clipsmart selesai dibangun ulang.');
}

function deleteSelectedSession() {
  const ui = SpreadsheetApp.getUi();
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const reportSheet = spreadsheet.getActiveSheet();
  const reportName = reportSheet.getName();
  if (!['Aktivitas', 'Ringkasan Sesi'].includes(reportName)) {
    ui.alert('Pilih baris dari tab Aktivitas atau Ringkasan Sesi terlebih dahulu.');
    return;
  }
  const selection = reportSheet.getActiveRange();
  if (!selection || selection.getNumRows() !== 1 || selection.getRow() < 2) {
    ui.alert('Pilih satu baris data (bukan judul) dari Aktivitas atau Ringkasan Sesi.');
    return;
  }
  const sessionId = String(reportSheet.getRange(selection.getRow(), 1).getValue() || '').trim();
  if (!sessionId) {
    ui.alert('ID sesi pada baris terpilih tidak ditemukan.');
    return;
  }

  const dataSheet = getSheet(spreadsheet, DATA_SHEET, ['id', 'serverUpdatedAt', 'json']);
  const lastRow = dataSheet.getLastRow();
  const rows = lastRow > 1 ? dataSheet.getRange(2, 1, lastRow - 1, 3).getValues() : [];
  const index = rows.findIndex((row) => String(row[0]) === sessionId);
  if (index < 0) {
    ui.alert('Sesi tidak ditemukan di data penyimpanan. Bangun ulang rekap sebelum mencoba lagi.');
    return;
  }
  const stored = JSON.parse(rows[index][2]);
  if (stored.deleted === true) {
    ui.alert('Sesi ini sudah dihapus.');
    return;
  }

  const productCount = (stored.batches || []).reduce((sum, batch) => sum + (batch.items || []).length, 0);
  const confirmation = ui.alert(
    'Hapus satu sesi?',
    `Sesi "${stored.land || 'Tanpa nama'}" tanggal ${stored.date || '—'} beserta ${stored.batches ? stored.batches.length : 0} batch dan ${productCount} catatan produk akan dihapus dari laporan dan data Sheet. Perangkat akan menerapkan penghapusan ini saat sinkron berikutnya. Lanjutkan?`,
    ui.ButtonSet.YES_NO
  );
  if (confirmation !== ui.Button.YES) return;

  const deletedAt = Math.max(Date.now(), (Number(rows[index][1]) || 0) + 1);
  rows[index] = [sessionId, deletedAt, JSON.stringify({
    id: sessionId,
    deleted: true,
    deletedAt: deletedAt,
    updatedAt: deletedAt
  })];
  dataSheet.getRange(2, 1, rows.length, 3).setValues(rows);
  rebuild(spreadsheet, rows);
  ui.alert('Sesi dihapus dari Aktivitas dan semua rekap. Perangkat akan menghapus salinannya saat disinkronkan.');
}

function rebuild(spreadsheet, rows) {
  const sessions = rows
    .map((row) => JSON.parse(row[2]))
    .filter((session) => session && session.deleted !== true)
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))
      || (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
  const sprayIntervals = buildSprayIntervals(sessions);
  const activities = [];
  const sessionRows = [];
  const landTotals = Object.create(null);
  const productTotals = Object.create(null);

  sessions.forEach((session) => {
    let sessionWater = 0;
    let sessionPlannedWater = 0;
    let sessionCost = 0;
    let sessionCostComplete = true;
    let sessionPlannedCost = 0;
    let hasPlannedCost = false;
    let sessionHasItems = false;
    let productCount = 0;
    const plants = Number(session.plantCount) || '';
    const seenProducts = Object.create(null);
    (session.batches || []).forEach((batch, batchIndex) => {
      sessionWater += Number(batch.waterTotal) || 0;
      sessionPlannedWater += Number(batch.estimate && batch.estimate.waterTotalL) || 0;
      const confirmed = new Date(Number(batch.confirmedAt) || 0);
      const confirmedTime = isNaN(confirmed.getTime()) ? '' : confirmed;
      (batch.items || []).forEach((item) => {
        const quantity = Number(item.quantity) || 0;
        const hasItemCost = item.cost !== null && item.cost !== undefined && item.cost !== ''
          && Number.isFinite(Number(item.cost));
        const cost = hasItemCost ? Number(item.cost) : 0;
        const plannedQuantity = Number(item.plannedQuantity) || 0;
        const plannedCost = Number(item.plannedCost) || 0;
        sessionHasItems = true;
        if (!hasItemCost) sessionCostComplete = false;
        if (item.plannedCost != null) hasPlannedCost = true;
        const category = item.category || 'Belum diklasifikasi';
        const unit = item.unit || '';
        const productKey = String(item.name || '').trim().toLocaleLowerCase();
        const intervalKey = `${session.id}|${productKey}`;
        activities.push([
          session.id, batch.id, session.land, session.date, confirmedTime,
          methodName(session.method, session.technique), taburTechniqueName(session),
          plants, batchIndex + 1, Number(batch.repeats) || 1,
          Number(batch.waterTotal) || '', category, item.name,
          Number(item.perBatch) || quantity, quantity, unit,
          Number(item.dose) || '', Number(item.basisL) || '',
          Number(item.packageSize) || '', Number(item.packagePrice) || '',
          hasItemCost ? cost : '',
          session.method === 'spray' && plants ? quantity / plants : '',
          plants && hasItemCost ? cost / plants : '',
          session.method === 'spray' ? sprayIntervals[intervalKey] || '' : '',
          session.note || '',
          Number(session.areaM2) || '',
          Number(session.applicationPoints) || '',
          Number(batch.estimate && batch.estimate.waterTotalL) || '',
          plannedQuantity || '',
          plannedQuantity ? quantity - plannedQuantity : '',
          item.plannedCost == null ? '' : plannedCost,
          item.plannedCost == null || !hasItemCost ? '' : cost - plannedCost,
          session.taburDoseBasis || '',
          Number(session.taburDoseRate) || '',
          JSON.stringify(item.nutrients || {}), Number(item.density) || '',
          item.activeIngredient || '', item.activeIngredientContent || '', item.activeIngredientUnit || ''
        ]);
        productCount++;
        seenProducts[`${item.name}|${unit}`] = true;
        const period = String(session.date || '').slice(0, 7);
        const group = unitGroup(unit);
        const baseQuantity = quantity * unitFactor(unit);
        addTotal(landTotals, [session.land, period, methodName(session.method, session.technique), category, item.name, group].join('|'), {
          land: session.land, period, method: methodName(session.method, session.technique), category, product: item.name,
          unit: baseUnit(unit), quantity: baseQuantity, batches: 1, cost: cost, costComplete: hasItemCost
        });
        addTotal(productTotals, [period, session.land, methodName(session.method, session.technique), category, item.name, group].join('|'), {
          period, land: session.land, method: methodName(session.method, session.technique), category, product: item.name,
          unit: baseUnit(unit), quantity: baseQuantity, entries: 1, cost: cost, costComplete: hasItemCost
        });
        if (hasItemCost) sessionCost += cost;
        sessionPlannedCost += plannedCost;
      });
    });
    sessionRows.push([
      session.id, session.land, session.date, methodName(session.method, session.technique),
      taburTechniqueName(session), plants || '', (session.batches || []).length,
      sessionWater || '', Object.keys(seenProducts).length,
      sessionHasItems && sessionCostComplete ? sessionCost : '',
      plants && sessionHasItems && sessionCostComplete ? sessionCost / plants : '', session.note || '',
      Number(session.areaM2) || '', Number(session.applicationPoints) || '',
      sessionPlannedWater || '', hasPlannedCost ? sessionPlannedCost : '',
      hasPlannedCost && sessionHasItems && sessionCostComplete ? sessionCost - sessionPlannedCost : '',
      sessionWater > 0 && sessionHasItems && sessionCostComplete ? sessionCost / sessionWater : '',
      session.taburDoseBasis || '', Number(session.taburDoseRate) || '',
      Number(session.areaM2) > 0 && sessionHasItems && sessionCostComplete ? sessionCost / Number(session.areaM2) : '',
      Number(session.applicationPoints) > 0 && sessionHasItems && sessionCostComplete ? sessionCost / Number(session.applicationPoints) : ''
    ]);
  });

  const landRows = Object.keys(landTotals).sort().map((key) => {
    const value = landTotals[key];
    return [value.land, value.period, value.method, value.category, value.product,
      value.unit, value.quantity, value.batches, value.costComplete ? value.cost : ''];
  });
  const productRows = Object.keys(productTotals).sort().map((key) => {
    const value = productTotals[key];
    return [value.period, value.land, value.method, value.category, value.product,
      value.unit, value.quantity, value.entries, value.costComplete ? value.cost : ''];
  });

  writeSheet(spreadsheet, 'Aktivitas', ACTIVITY_HEADERS, activities, {
    quantity: [8, 9, 10, 11, 14, 15, 17, 18, 19, 22, 24, 26, 27, 28, 29, 30, 34],
    money: [20, 21, 31, 32], moneyDecimal: [23], date: [4], datetime: [5]
  });
  writeSheet(spreadsheet, 'Ringkasan Sesi', SESSION_HEADERS, sessionRows, {
    quantity: [6, 7, 8, 9, 13, 14, 15, 20], money: [10, 16, 17], moneyDecimal: [11, 18, 21, 22], date: [3]
  });
  writeSheet(spreadsheet, 'Rekap Lahan', LAND_HEADERS, landRows, { quantity: [7, 8], money: [9] });
  writeSheet(spreadsheet, 'Rekap Produk', PRODUCT_HEADERS, productRows, { quantity: [7, 8], money: [9] });
  try {
    spreadsheet.getSheetByName(DATA_SHEET).hideSheet();
  } catch (error) {
    console.error('Sheet data kanonis tidak dapat disembunyikan:', error);
  }
}

function ensureReportSheets(spreadsheet) {
  getSheet(spreadsheet, 'Aktivitas', ACTIVITY_HEADERS);
  getSheet(spreadsheet, 'Ringkasan Sesi', SESSION_HEADERS);
  getSheet(spreadsheet, 'Rekap Lahan', LAND_HEADERS);
  getSheet(spreadsheet, 'Rekap Produk', PRODUCT_HEADERS);
}

function getProductCatalog(spreadsheet) {
  const sheet = getProductCatalogSheet(spreadsheet);

  const lastRow = sheet.getLastRow();
  const allRows = sheet.getLastRow() > 1
    ? sheet.getRange(2, 1, sheet.getLastRow() - 1, PRODUCT_CATALOG_HEADERS.length).getValues()
    : [];
  const productsByName = Object.create(null);
  allRows.forEach((row) => {
    const name = String(row[0] || '').trim();
    if (!name || name.length > 100) return;
    const key = name.toLocaleLowerCase();
    if (productsByName[key]) {
      throw new Error(`Nama produk duplikat di Master Produk: "${name}". Sisakan satu baris untuk tiap nama produk.`);
    }
    productsByName[key] = {
      name: name,
      category: PRODUCT_CATEGORIES.includes(row[1]) ? row[1] : 'Pupuk',
      unit: PRODUCT_UNITS.includes(row[2]) ? row[2] : 'ml',
      packageSize: Number(row[3]) > 0 ? Number(row[3]) : null,
      packagePrice: Number(row[4]) > 0 ? Number(row[4]) : null,
      active: isProductActive(row[5]),
      updatedAt: dateToMilliseconds(row[22]),
      nutrients: readNutrientsFromRow(row),
      density: Number(row[21]) > 0 ? Number(row[21]) : null,
      activeIngredient: String(row[6] || ''),
      activeIngredientContent: Number(row[10]) > 0 ? Number(row[10]) : null,
      activeIngredientUnit: String(row[11] || '')
    };
  });
  return Object.keys(productsByName).sort().map((key) => productsByName[key]);
}

function getProductCatalogSheet(spreadsheet) {
  const sheet = getSheet(spreadsheet, PRODUCT_CATALOG_SHEET, PRODUCT_CATALOG_HEADERS);
  const existingHeaders = sheet.getRange(1, 1, 1, 6).getValues()[0];
  if (PRODUCT_CATALOG_HEADERS.slice(0, 6).some((header, index) => existingHeaders[index] !== header)) {
    throw new Error(`Header sheet "${PRODUCT_CATALOG_SHEET}" tidak sesuai.`);
  }
  sheet.getRange(1, 7, 1, PRODUCT_CATALOG_HEADERS.length - 6).setValues([PRODUCT_CATALOG_HEADERS.slice(6)]);
  const headers = sheet.getRange(1, 1, 1, PRODUCT_CATALOG_HEADERS.length).getValues()[0];
  if (PRODUCT_CATALOG_HEADERS.some((header, index) => headers[index] !== header)) {
    throw new Error(`Header sheet "${PRODUCT_CATALOG_SHEET}" tidak sesuai.`);
  }
  sheet.getRange(1, 1).setNote('Master produk aplikasi. Harga yang diubah di Sheet atau aplikasi digunakan untuk pemakaian berikutnya. Aktivitas lama menyimpan snapshot biaya.');
  sheet.getRange(1, 6).setNote('FALSE menonaktifkan produk dari pilihan aplikasi. Sel kosong dianggap aktif.');
  sheet.getRange(1, 7).setNote('Nama bahan aktif persis seperti label produk pestisida.');
  NUTRIENT_KEYS.forEach((key, index) => {
    const column = [8, 9, 10, 13, 14, 15, 16, 17, 18, 19, 20, 21][index];
    sheet.getRange(1, column).setNote(`Persentase ${key} (% b/b) sesuai label atau lembar teknis; kosongkan bila tidak tercantum.`);
  });
  sheet.getRange(1, 11).setNote('Kadar bahan aktif sesuai label; isi satuan kadar di kolom berikutnya.');
  sheet.getRange(1, 22).setNote('Densitas gram per ml untuk konversi produk cair bila diketahui dari label/lembar teknis.');
  sheet.getRange(1, 23).setNote('Waktu perubahan untuk mendeteksi konflik antara aplikasi dan Sheet.');
  sheet.setFrozenRows(1);
  sheet.setFrozenColumns(2);
  sheet.setRowHeight(1, 42);
  sheet.getRange(1, 1, 1, PRODUCT_CATALOG_HEADERS.length).setWrap(true).setFontWeight('bold').setFontColor('#ffffff');
  sheet.getRange(1, 1, 1, 6).setBackground('#087f5b');
  sheet.getRange(1, 7, 1, 1).setBackground('#c2410c');
  sheet.getRange(1, 8, 1, 3).setBackground('#047857');
  sheet.getRange(1, 11, 1, 2).setBackground('#c2410c');
  sheet.getRange(1, 13, 1, 9).setBackground('#047857');
  sheet.getRange(1, 22, 1, 2).setBackground('#1d4ed8');
  [200, 125, 130, 165, 180, 75, 190, 115, 125, 115, 140, 160, ...Array(9).fill(100), 130, 165]
    .forEach((width, index) => sheet.setColumnWidth(index + 1, width));
  const productRows = Math.max(sheet.getLastRow() - 1, 1);
  sheet.getRange(2, 4, productRows, 1).setNumberFormat('#,##0.###');
  sheet.getRange(2, 5, productRows, 1).setNumberFormat('"Rp" #,##0');
  [8, 9, 10, 13, 14, 15, 16, 17, 18, 19, 20].forEach((column) => {
    sheet.getRange(2, column, productRows, 1).setNumberFormat('0.##"%"');
  });
  sheet.getRange(2, 11, productRows, 1).setNumberFormat('#,##0.###');
  sheet.getRange(2, 22, productRows, 1).setNumberFormat('#,##0.###');
  sheet.getRange(2, 23, productRows, 1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
  return sheet;
}

function applyProductChanges(spreadsheet, changes) {
  if (changes.length > 500) throw new Error('Maksimal 500 perubahan master produk per sinkronisasi.');
  if (!changes.length) return { acceptedNames: [], conflicts: [] };
  const sheet = getProductCatalogSheet(spreadsheet);
  const lastRow = sheet.getLastRow();
  const rows = lastRow > 1
    ? sheet.getRange(2, 1, lastRow - 1, PRODUCT_CATALOG_HEADERS.length).getValues()
    : [];
  const indexByName = Object.create(null);
  rows.forEach((row, index) => {
    const name = String(row[0] || '').trim();
    if (!name) return;
    const key = name.toLocaleLowerCase();
    if (indexByName[key] !== undefined) {
      throw new Error(`Nama produk duplikat di Master Produk: "${name}". Rapikan baris duplikat sebelum menyimpan perubahan.`);
    }
    indexByName[key] = index;
  });
  let latestTimestamp = rows.reduce((latest, row) => Math.max(latest, dateToMilliseconds(row[22])), 0);
  const now = Math.max(Date.now(), latestTimestamp + 1);
  const acceptedNames = [];
  const conflicts = [];
  const seen = Object.create(null);

  changes.forEach((product) => {
    validateProductChange(product);
    const name = product.name.trim();
    const key = name.toLocaleLowerCase();
    if (seen[key]) throw new Error(`Produk "${name}" muncul lebih dari sekali dalam perubahan.`);
    seen[key] = true;
    const index = indexByName[key];
    if (index !== undefined && Number(product.updatedAt) <= dateToMilliseconds(rows[index][22])) {
      conflicts.push(productFromRow(rows[index]));
      return;
    }
    const row = [
      name, product.category, product.unit,
      Number(product.packageSize) > 0 ? Number(product.packageSize) : '',
      Number(product.packagePrice) > 0 ? Number(product.packagePrice) : '',
      product.active === true,
      String(product.activeIngredient || ''),
      Number(product.nutrients && product.nutrients.N) || '',
      Number(product.nutrients && product.nutrients.P2O5) || '',
      Number(product.nutrients && product.nutrients.K2O) || '',
      Number(product.activeIngredientContent) || '', String(product.activeIngredientUnit || ''),
      ...NUTRIENT_KEYS.slice(3).map((key) => Number(product.nutrients && product.nutrients[key]) || ''),
      Number(product.density) > 0 ? Number(product.density) : '', new Date(now)
    ];
    if (index === undefined) {
      indexByName[key] = rows.length;
      rows.push(row);
    } else {
      rows[index] = row;
    }
    acceptedNames.push(name);
    latestTimestamp = now;
  });

  if (rows.length) {
    sheet.getRange(2, 1, rows.length, PRODUCT_CATALOG_HEADERS.length)
      .setValues(rows.map((row) => row.map(safeCell)));
    sheet.getRange(2, 23, rows.length, 1).setNumberFormat('yyyy-mm-dd hh:mm:ss');
  }
  return { acceptedNames: acceptedNames, conflicts: conflicts };
}

function validateProductChange(product) {
  if (!product || typeof product.name !== 'string' || !product.name.trim() || product.name.trim().length > 100) {
    throw new Error('Nama Master Produk tidak valid.');
  }
  if (!PRODUCT_CATEGORIES.includes(product.category) || !PRODUCT_UNITS.includes(product.unit)) {
    throw new Error(`Kategori atau satuan produk "${product.name}" tidak valid.`);
  }
  const packageSize = Number(product.packageSize) || 0;
  const packagePrice = Number(product.packagePrice) || 0;
  if (packageSize < 0 || packagePrice < 0 || (packagePrice > 0 && packageSize <= 0)) {
    throw new Error(`Isi kemasan produk "${product.name}" diperlukan jika harga kemasan diisi.`);
  }
  if (typeof product.active !== 'boolean' || !(Number(product.updatedAt) > 0)) {
    throw new Error(`Status atau waktu perubahan produk "${product.name}" tidak valid.`);
  }
  validateNutrients(product.nutrients);
  if (product.activeIngredientContent != null && Number(product.activeIngredientContent) < 0) {
    throw new Error(`Kadar bahan aktif produk "${product.name}" tidak valid.`);
  }
  const activeIngredientUnits = ['', '%', 'g/L', 'g/kg', 'mg/L', 'mg/kg'];
  if (!activeIngredientUnits.includes(String(product.activeIngredientUnit || ''))
      || (Number(product.activeIngredientContent) > 0 && !String(product.activeIngredientUnit || ''))) {
    throw new Error(`Satuan kadar bahan aktif produk "${product.name}" tidak valid.`);
  }
  if (product.density != null && Number(product.density) < 0) throw new Error(`Densitas produk "${product.name}" tidak valid.`);
}

function validateNutrients(nutrients) {
  if (nutrients == null) return;
  if (typeof nutrients !== 'object' || Array.isArray(nutrients)) throw new Error('Format analisis hara tidak valid.');
  Object.keys(nutrients).forEach((name) => {
    const value = Number(nutrients[name]);
    if (!/^(N|P2O5|K2O|Ca|Mg|S|Fe|Mn|Zn|Cu|B|Mo)$/.test(name) || !Number.isFinite(value) || value < 0 || value > 100) {
      throw new Error(`Kadar unsur hara ${name} harus berupa angka 0–100 (% b/b).`);
    }
  });
}

function productFromRow(row) {
  return {
    name: String(row[0] || '').trim(),
    category: PRODUCT_CATEGORIES.includes(row[1]) ? row[1] : 'Pupuk',
    unit: PRODUCT_UNITS.includes(row[2]) ? row[2] : 'ml',
    packageSize: Number(row[3]) > 0 ? Number(row[3]) : null,
    packagePrice: Number(row[4]) > 0 ? Number(row[4]) : null,
    active: isProductActive(row[5]),
    updatedAt: dateToMilliseconds(row[22]),
    nutrients: readNutrientsFromRow(row),
    density: Number(row[21]) > 0 ? Number(row[21]) : null,
    activeIngredient: String(row[6] || ''),
    activeIngredientContent: Number(row[10]) > 0 ? Number(row[10]) : null,
    activeIngredientUnit: String(row[11] || '')
  };
}

function readNutrientsFromRow(row) {
  const nutrients = {};
  NUTRIENT_KEYS.forEach((key, index) => {
    const value = Number(row[[7, 8, 9, 12, 13, 14, 15, 16, 17, 18, 19, 20][index]]);
    if (Number.isFinite(value) && value > 0) nutrients[key] = value;
  });
  validateNutrients(nutrients);
  return nutrients;
}

function dateToMilliseconds(value) {
  if (value instanceof Date && !isNaN(value.getTime())) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function isProductActive(value) {
  if (value === false || value === 0) return false;
  const normalized = String(value == null ? '' : value).trim().toLocaleLowerCase();
  return !['false', '0', 'no', 'tidak', 'nonaktif'].includes(normalized);
}

function addTotal(map, key, initial) {
  if (!map[key]) map[key] = initial;
  else {
    map[key].quantity += initial.quantity;
    map[key].cost += initial.cost;
    map[key].costComplete = map[key].costComplete && initial.costComplete;
    if (initial.batches) map[key].batches += initial.batches;
    if (initial.entries) map[key].entries += initial.entries;
  }
}

function unitGroup(unit) {
  if (unit === 'ml' || unit === 'L') return 'volume';
  if (unit === 'g' || unit === 'kg') return 'mass';
  return 'count';
}

function unitFactor(unit) {
  if (unit === 'L' || unit === 'kg') return 1000;
  return 1;
}

function baseUnit(unit) {
  const group = unitGroup(unit);
  return group === 'volume' ? 'ml' : group === 'mass' ? 'g' : 'pcs';
}

function buildSprayIntervals(sessions) {
  const lastDateByLandProduct = Object.create(null);
  const intervalByLandProductDate = Object.create(null);
  const intervals = Object.create(null);
  sessions.forEach((session) => {
    if (session.method !== 'spray') return;
    const products = Object.create(null);
    (session.batches || []).forEach((batch) => (batch.items || []).forEach((item) => {
      const productName = String(item.name || '').trim();
      if (productName) products[productName.toLocaleLowerCase()] = true;
    }));
    Object.keys(products).forEach((productName) => {
      const landName = String(session.land || '').trim().toLocaleLowerCase();
      const key = `${landName}|${productName}`;
      const dateKey = `${key}|${session.date}`;
      const previousDate = lastDateByLandProduct[key];
      if (!Object.prototype.hasOwnProperty.call(intervalByLandProductDate, dateKey)) {
        intervalByLandProductDate[dateKey] = previousDate ? dayDifference(session.date, previousDate) : '';
        if (!previousDate || session.date > previousDate) lastDateByLandProduct[key] = session.date;
      }
      const interval = intervalByLandProductDate[dateKey];
      intervals[`${session.id}|${productName}`] = interval || '';
    });
  });
  return intervals;
}

function dayDifference(later, earlier) {
  const laterParts = String(later || '').split('-').map(Number);
  const earlierParts = String(earlier || '').split('-').map(Number);
  if (laterParts.length !== 3 || earlierParts.length !== 3) return '';
  const laterTime = Date.UTC(laterParts[0], laterParts[1] - 1, laterParts[2]);
  const earlierTime = Date.UTC(earlierParts[0], earlierParts[1] - 1, earlierParts[2]);
  const difference = Math.round((laterTime - earlierTime) / 86400000);
  return Number.isFinite(difference) && difference > 0 ? difference : '';
}

function taburTechniqueName(session) {
  const techniques = {
    sebar: 'Tabur sebar',
    tugal: 'Tugal / lubang',
    pupuk_dasar: 'Pupuk dasar'
  };
  const technique = session.technique || (session.method === 'tugal' ? 'tugal' : session.method === 'pupuk_dasar' ? 'pupuk_dasar' : '');
  return techniques[technique] || (session.method === 'tabur' ? techniques.sebar : '');
}

function methodName(method) {
  const names = {
    spray: 'Spray / semprot',
    kocor: 'Kocor',
    tabur: 'Tabur',
    lainnya: 'Lainnya'
  };
  return names[method] || (method === 'tugal' || method === 'pupuk_dasar' ? 'Tabur' : 'Lainnya');
}

function writeSheet(spreadsheet, name, headers, rows, formats) {
  const sheet = getSheet(spreadsheet, name, headers);
  const filter = sheet.getFilter();
  if (filter) filter.remove();
  sheet.clearContents();
  sheet.getRange(1, 1, 1, headers.length)
    .setValues([headers])
    .setFontWeight('bold')
    .setBackground('#e4f2e8');
  sheet.setFrozenRows(1);
  if (rows.length) sheet.getRange(2, 1, rows.length, headers.length)
    .setValues(rows.map((row) => row.map(safeCell)));
  applyFormat(sheet, rows.length, formats);
  if (rows.length) sheet.getRange(1, 1, rows.length + 1, headers.length).createFilter();
  sheet.autoResizeColumns(1, headers.length);
}

function safeCell(value) {
  if (typeof value !== 'string') return value;
  return /^[=+\-@]/.test(value) ? "'" + value : value;
}

function applyFormat(sheet, rowCount, formats) {
  if (!rowCount) return;
  (formats.date || []).forEach((column) => sheet.getRange(2, column, rowCount).setNumberFormat('yyyy-mm-dd'));
  (formats.datetime || []).forEach((column) => sheet.getRange(2, column, rowCount).setNumberFormat('yyyy-mm-dd hh:mm'));
  (formats.quantity || []).forEach((column) => sheet.getRange(2, column, rowCount).setNumberFormat('#,##0.###'));
  (formats.money || []).forEach((column) => sheet.getRange(2, column, rowCount).setNumberFormat('#,##0'));
  (formats.moneyDecimal || []).forEach((column) => sheet.getRange(2, column, rowCount).setNumberFormat('#,##0.00'));
}

function getSheet(spreadsheet, name, headers) {
  let sheet = spreadsheet.getSheetByName(name);
  if (!sheet) sheet = spreadsheet.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function jsonOutput(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
