import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceSimulationTick,
  assignEquipmentToSite,
  assignWorkerToSite,
  buyEquipment,
  buyVehicle,
  calculateEstimatePreview,
  createInitialState,
  dispatchWarehouseTransfer,
  generateLocalAdvice,
  hireWorker,
  issueInvoice,
  orderMaterials,
  resolveRandomEvent,
  submitEstimate,
  upgradeWarehouse,
} from './engine';
import { emptyStock, sumStock } from './catalog';

test('deterministic seeded initialization produces identical state', () => {
  const a = createInitialState('namur-start', 'SEED-42');
  const b = createInitialState('namur-start', 'SEED-42');
  assert.deepEqual(a, b);
  assert.equal(a.workers.length, 3);
  assert.equal(a.vehicles.length, 1);
  assert.equal(a.sites.length, 5);
  assert.equal(a.suppliers.length, 2);
});

test('estimate calculation & contract submission updates site state deterministically', () => {
  let state = createInitialState('namur-start', 'SEED-101');
  state.phase = 'playing';
  const site = state.sites[1]; // Atelier Boulangerie

  const preview = calculateEstimatePreview(state, site, 16, 'standard');
  assert.ok(preview.quotedPrice > preview.estimatedTotalCost);
  assert.ok(preview.acceptanceProbability > 0.75);

  const res = submitEstimate(state, site.id, 16, 'standard');
  assert.equal(res.accepted, true);
  const updatedSite = res.state.sites.find((s) => s.id === site.id)!;
  assert.equal(updatedSite.status, 'active');
  assert.equal(updatedSite.quotedPrice, preview.quotedPrice);
  assert.equal(res.state.objectives.find((o) => o.id === 'obj-first-contract')?.completed, true);
});

test('material delivery via van progresses vehicle and unloads onto site, unlocking work', () => {
  let state = createInitialState('namur-start', 'SEED-WORKFLOW');
  state.phase = 'playing';
  state.autoPauseDailySummary = false;

  const siteId = 'site-boulangerie';
  const sub = submitEstimate(state, siteId, 14, 'standard');
  assert.equal(sub.accepted, true);
  state = sub.state;

  // Assign two workers + equipment
  state = assignWorkerToSite(state, state.workers[0].id, siteId);
  state = assignWorkerToSite(state, state.workers[1].id, siteId);
  state = assignEquipmentToSite(state, state.equipment[0].id, siteId);

  // Transfer concrete from warehouse (3 units needed for prep phase)
  const transfer = dispatchWarehouseTransfer(
    state,
    siteId,
    { ...emptyStock(), concrete: 3 },
    state.vehicles[0].id
  );
  assert.equal(transfer.ok, true);
  state = transfer.state;
  assert.equal(state.vehicles[0].status, 'to_site');

  // Advance simulation several hours so van delivers and workers build
  for (let i = 0; i < 8; i++) {
    state = advanceSimulationTick(state, 0.75);
    if (state.activeEvent) {
      state = resolveRandomEvent(state, state.activeEvent.choices[0].id);
    }
  }

  const site = state.sites.find((s) => s.id === siteId)!;
  assert.ok(site.materialsOnSite.concrete >= 3, 'concrete should be delivered');
  assert.ok(site.progress > 0, 'site progress should increase once workers and materials are present');
});

test('full lifecycle: purchase materials, complete site, invoice and collect cash', () => {
  let state = createInitialState('croissance-wallonne', 'SEED-FULL-CYCLE');
  state.phase = 'playing';
  state.autoPauseDailySummary = false;

  const siteId = 'site-boulangerie';
  const sub = submitEstimate(state, siteId, 15, 'intensive');
  assert.equal(sub.accepted, true);
  state = sub.state;

  // Assign all 3 workers
  for (const w of state.workers) {
    state = assignWorkerToSite(state, w.id, siteId);
  }

  // Buy all remaining required materials across two vehicle trips
  // Required for boulangerie: concrete 3, timber 5, bricks 2, insulation 3, electrical 2 (15 units total)
  const cashBeforeOrder = state.cash;
  const order1 = orderMaterials(
    state,
    'sup-bricomat',
    siteId,
    { ...emptyStock(), concrete: 3, timber: 5, bricks: 2 },
    state.vehicles[0].id
  );
  assert.equal(order1.ok, true);
  state = order1.state;
  assert.ok(state.cash < cashBeforeOrder, 'ordering materials deducts cash');

  // Tick until van returns to depot
  for (let i = 0; i < 30 && state.vehicles[0].status !== 'parked'; i++) {
    state = advanceSimulationTick(state, 0.5);
    if (state.activeEvent) state = resolveRandomEvent(state, state.activeEvent.choices[0].id);
  }
  assert.equal(state.vehicles[0].status, 'parked');

  // Order second batch
  const order2 = orderMaterials(
    state,
    'sup-technipro',
    siteId,
    { ...emptyStock(), insulation: 3, electrical: 2 },
    state.vehicles[0].id
  );
  assert.equal(order2.ok, true);
  state = order2.state;

  // Simulate days until completion
  let milestoneIssued = false;
  for (let i = 0; i < 160; i++) {
    state = advanceSimulationTick(state, 1.0);
    if (state.activeEvent) {
      state = resolveRandomEvent(state, state.activeEvent.choices[0].id);
    }
    const s = state.sites.find((x) => x.id === siteId)!;
    if (!milestoneIssued && s.progress >= 50 && s.status === 'active') {
      const m = issueInvoice(state, siteId, 'milestone');
      assert.equal(m.ok, true);
      state = m.state;
      milestoneIssued = true;
    }
    if (s.status === 'completed') break;
  }

  const finishedSite = state.sites.find((x) => x.id === siteId)!;
  assert.equal(finishedSite.status, 'completed');
  assert.equal(finishedSite.progress, 100);

  const fin = issueInvoice(state, siteId, 'final');
  assert.equal(fin.ok, true);
  state = fin.state;
  assert.ok(state.invoices.length >= 1);

  // Advance 4 more days so invoice settles
  for (let i = 0; i < 45; i++) {
    state = advanceSimulationTick(state, 1.0);
    if (state.activeEvent) state = resolveRandomEvent(state, state.activeEvent.choices[0].id);
  }
  const paidInvoices = state.invoices.filter((inv) => inv.status === 'paid');
  assert.ok(paidInvoices.length >= 1, 'invoices should settle into cash after due day');
});

test('company expansion: hiring, equipment, vehicle, and warehouse upgrade', () => {
  let state = createInitialState('croissance-wallonne', 'SEED-EXPAND');
  state.phase = 'playing';

  const h = hireWorker(state, state.candidates[0].id);
  assert.equal(h.ok, true);
  state = h.state;
  assert.equal(state.workers.length, 4);

  const eq = buyEquipment(state, 0);
  assert.equal(eq.ok, true);
  state = eq.state;
  assert.equal(state.equipment.length, 3);

  const veh = buyVehicle(state, 'veh-van-2');
  assert.equal(veh.ok, true);
  state = veh.state;
  assert.equal(state.vehicles.length, 2);

  const up = upgradeWarehouse(state);
  assert.equal(up.ok, true);
  state = up.state;
  assert.equal(state.warehouseLevel, 2);
  assert.ok(state.warehouseCapacity > 24);
});

test('local deterministic advisor produces structured guidance with explicit uncertainty', () => {
  const state = createInitialState('namur-start', 'SEED-ADVISOR');
  const report = generateLocalAdvice(state);
  assert.equal(report.source, 'local');
  assert.ok(report.recommendations.length >= 1);
  assert.ok(report.uncertaintyDisclosure.length > 20);
  assert.ok(report.cashRunwayDays > 0);
  assert.equal(sumStock(state.warehouseStock), 12);
});
