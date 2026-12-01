const test = require('node:test');
const assert = require('node:assert/strict');
const HydroModel = require('../hydro-model.js');

const sampleZones = [
    {
        region: 'tashkent',
        risk: 'high',
        name: "Chilonzor / Bo'zsuv kanali",
        sectorType: 'Kanal',
        densityWeight: 1.25,
        baseLatLngs: [
            [41.356, 69.286],
            [41.362, 69.298],
            [41.328, 69.268],
            [41.296, 69.236],
            [41.290, 69.222],
            [41.322, 69.252]
        ]
    },
    {
        region: 'sardoba',
        risk: 'high',
        name: "Sardoba suv ombori — to'g'on va havza",
        sectorType: 'Suv ombori',
        densityWeight: 1.42,
        baseLatLngs: [
            [40.208, 68.422],
            [40.246, 68.416],
            [40.260, 68.448],
            [40.248, 68.476],
            [40.214, 68.472],
            [40.202, 68.446]
        ]
    }
];

test('safeNum and clamp guard against NaN, Infinity, and out-of-range inputs', () => {
    assert.equal(HydroModel.safeNum(NaN, 3.0), 3.0);
    assert.equal(HydroModel.safeNum(undefined, 3.0), 3.0);
    assert.equal(HydroModel.safeNum('', 3.0), 3.0);
    assert.equal(HydroModel.safeNum('6.5', 3.0), 6.5);
    assert.equal(HydroModel.clamp(-5, 0.5, 10), 0.5);
    assert.equal(HydroModel.clamp(99, 0.5, 10), 10);
    assert.equal(HydroModel.clamp(NaN, 0.5, 10), 0.5);
});

test('polygon containment and distance return 0 inside and positive meters outside', () => {
    const poly = sampleZones[1].baseLatLngs;
    assert.equal(HydroModel.isPointInPolygon([40.232, 68.448], poly), true);
    assert.equal(HydroModel.getDistanceToPolygonMeters(40.232, 68.448, poly), 0);
    const outsideDist = HydroModel.getDistanceToPolygonMeters(41.3111, 69.2797, poly);
    assert.ok(outsideDist > 100000, 'Tashkent should be >100km from Sardoba');
});

test('calculateImpactMetrics increases monotonically with water level', () => {
    const low = HydroModel.calculateImpactMetrics({
        floodZones: sampleZones,
        waterLevel: 1.5,
        lat: 41.326,
        lon: 69.260,
        regionKey: 'tashkent',
        currentDischarge: 68.5,
        dischargeSource: 'live'
    });
    const high = HydroModel.calculateImpactMetrics({
        floodZones: sampleZones,
        waterLevel: 8.5,
        lat: 41.326,
        lon: 69.260,
        regionKey: 'tashkent',
        currentDischarge: 68.5,
        dischargeSource: 'live'
    });

    assert.ok(high.highRisk > low.highRisk);
    assert.ok(high.medRisk > low.medRisk);
    assert.ok(high.infra > low.infra);
    assert.ok(high.numericArea > low.numericArea);
    assert.ok(high.riskScore > low.riskScore);
    assert.ok(high.riskScore <= 100 && low.riskScore >= 5);
});

test('getBasinBaselineDischarge provides positive finite offline discharge for all regions', () => {
    ['tashkent', 'fergana', 'samarkand', 'sardoba', 'unknown'].forEach(region => {
        const q = HydroModel.getBasinBaselineDischarge(region, 41.0, 69.0);
        assert.ok(Number.isFinite(q) && q > 0);
    });
});

test('getValidationMetrics returns Sardoba 2020 benchmark and higher confidence for live vs offline', () => {
    const metrics = HydroModel.calculateImpactMetrics({
        floodZones: sampleZones,
        waterLevel: 8.5,
        lat: 40.232,
        lon: 68.448,
        regionKey: 'sardoba',
        currentDischarge: 280,
        dischargeSource: 'live'
    });
    const valLive = HydroModel.getValidationMetrics('sardoba', 8.5, metrics, 'live');
    const valOffline = HydroModel.getValidationMetrics('sardoba', 8.5, metrics, 'baseline');

    assert.match(valLive.benchmarkName, /Sardoba/i);
    assert.ok(valLive.spatialIoU >= 0.8);
    assert.ok(valLive.confidencePct > valOffline.confidencePct);
    assert.equal(valLive.uncertaintyPct, 12);
    assert.equal(valOffline.uncertaintyPct, 22);
});

test('compareScenarios returns 4 ordered scenarios with increasing risk and area', () => {
    const rows = HydroModel.compareScenarios({
        floodZones: sampleZones,
        lat: 40.232,
        lon: 68.448,
        regionKey: 'sardoba',
        currentDischarge: 120,
        dischargeSource: 'live'
    });
    assert.equal(rows.length, 4);
    assert.deepEqual(rows.map(r => r.label), ['Normal', 'Heavy Rain', 'Dam Breach', 'Extreme Flood']);
    for (let i = 1; i < rows.length; i++) {
        assert.ok(rows[i].riskScore >= rows[i - 1].riskScore);
        assert.ok(Number(rows[i].areaKm2) > Number(rows[i - 1].areaKm2));
    }
});

test('formatReportCsv outputs valid CSV with escaped cells and scenario comparison rows', () => {
    const report = {
        generatedAt: '2026-12-02T00:00:00Z',
        location: { name: 'Sardoba, Sirdaryo', latitude: 40.23, longitude: 68.45 },
        scenario: { waterLevelMeters: 7.5, currentDischargeM3s: 120, max7DayDischargeM3s: 180, dischargeSource: 'live' },
        impactMetrics: {
            compositeRiskScore: 88,
            riskTier: 'critical',
            highRiskPopulation: 25000,
            mediumRiskPopulation: 40000,
            affectedBuildings: 1800,
            inundatedAreaKm2: 65.4,
            uncertaintyRange: '57.6–73.2 km²',
            nearestHazardZone: 'Sardoba dam',
            nearestDistanceKm: 0
        },
        validation: {
            benchmarkName: 'Sardoba Dam Breach (May 2020)',
            spatialIoU: 0.86,
            areaAgreementPct: 91,
            rmseMeters: 0.46,
            confidencePct: 87
        }
    };
    const comparison = HydroModel.compareScenarios({
        floodZones: sampleZones,
        lat: 40.232,
        lon: 68.448,
        regionKey: 'sardoba',
        currentDischarge: 120,
        dischargeSource: 'live'
    });
    const csv = HydroModel.formatReportCsv(report, comparison);
    assert.match(csv, /"Sardoba, Sirdaryo"/);
    assert.match(csv, /ScenarioComparison,WaterLevel_m,RiskScore/);
    assert.match(csv, /Extreme Flood,9.5,/);
});
