import { analyticsService } from '../analytics-service';
import { db, getDbPool } from '../../database';

// Mock do módulo de banco de dados
jest.mock('../../database', () => ({
    getDbPool: jest.fn(),
    db: {
        query: {
            vehicles: {
                findMany: jest.fn(),
            },
            trips: {
                findMany: jest.fn(),
            },
        },
    },
}));

describe('AnalyticsService', () => {
    const mockUserId = 'user-123';

    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('getFleetMetrics', () => {
        it('should calculate fleet metrics correctly', async () => {
            // A relação `status` (vehicle_status) encobre a coluna: os ativos vêm de outra consulta
            (db.query.vehicles.findMany as jest.Mock)
                .mockResolvedValueOnce([
                    { id: 1, status: { lastUpdate: new Date() } },
                    { id: 2, status: { lastUpdate: new Date(Date.now() - 10000000) } },
                ])
                .mockResolvedValueOnce([{ id: 1 }]);

            // Mock trips
            (db.query.trips.findMany as jest.Mock).mockResolvedValue([
                { vehicleId: 1, distance: 100 },
                { vehicleId: 1, distance: 50 },
            ]);

            const result = await analyticsService.getFleetMetrics(mockUserId);

            expect(result.totalVehicles.value).toBe(2);
            expect(result.activeVehicles.value).toBe(1);
            expect(result.onlineVehicles.value).toBe(1);
            expect(result.totalDistance.value).toBe(150);
        });
    });

    describe('getSecurityMetrics', () => {
        const mockTotals = (rows: Array<{ type: string; total: number }>) => {
            const query = jest.fn().mockResolvedValue({ rows });
            (getDbPool as jest.Mock).mockReturnValue({ query });
            return query;
        };

        it('should calculate security metrics correctly', async () => {
            const query = mockTotals([{ type: 'speed', total: 2 }, { type: 'geofence', total: 1 }]);

            const result = await analyticsService.getSecurityMetrics(mockUserId);

            expect(result.speedingViolations.value).toBe(2);
            expect(result.geofenceViolations.value).toBe(1);
            // Score: 100 - (3 * 5) = 85
            expect(result.riskScore.value).toBe(85);
            // Somente alertas de veículos do usuário
            expect(query).toHaveBeenCalledWith(expect.stringContaining('v.user_id = $1'), [mockUserId, null, null, null]);
        });

        it('limits the totals to the chosen vehicles and period', async () => {
            const query = mockTotals([]);

            await analyticsService.getSecurityMetrics(mockUserId, { vehicleIds: [7], from: '2026-01-01T00:00:00.000Z' });

            expect(query).toHaveBeenCalledWith(expect.stringContaining('v.id = ANY($2::int[])'), [mockUserId, [7], '2026-01-01T00:00:00.000Z', null]);
        });

        it('returns zero when there are no alerts', async () => {
            mockTotals([]);

            const result = await analyticsService.getSecurityMetrics(mockUserId);

            expect(result.speedingViolations.value).toBe(0);
            expect(result.riskScore.value).toBe(100);
        });
    });

    describe('checkAlerts', () => {
        const mockRows = (...results: unknown[][]) => {
            const query = jest.fn();
            results.forEach((rows) => query.mockResolvedValueOnce({ rows }));
            (getDbPool as jest.Mock).mockReturnValue({ query });
            return query;
        };

        it('reports speed and fuel readings beyond the limits', async () => {
            const query = mockRows([{ id: 10, vehicle_id: 1, speed: 95 }], [{ id: 2, name: 'Van', fuel_level: 8 }]);

            const alerts = await analyticsService.checkAlerts(mockUserId, { maxSpeed: 80, minFuelLevel: 15 });

            expect(query).toHaveBeenNthCalledWith(1, expect.stringContaining("interval '5 minutes'"), [mockUserId, 80]);
            expect(query).toHaveBeenNthCalledWith(2, expect.stringContaining('s.fuel_level < $2'), [mockUserId, 15]);
            expect(alerts).toMatchObject([
                { type: 'threshold', severity: 'warning', metric: 'speed', currentValue: 95, thresholdValue: 80, vehicleId: '1' },
                { type: 'threshold', severity: 'warning', metric: 'fuel_level', currentValue: 8, thresholdValue: 15, vehicleId: '2' },
            ]);
        });

        it('does not invent a limit when none is given', async () => {
            const query = mockRows();

            expect(await analyticsService.checkAlerts(mockUserId, { maxIdleTime: 5 })).toEqual([]);
            expect(query).not.toHaveBeenCalled();
        });

        it('propagates a query failure instead of reporting no alerts', async () => {
            (getDbPool as jest.Mock).mockReturnValue({ query: jest.fn().mockRejectedValue(new Error('banco')) });

            await expect(analyticsService.checkAlerts(mockUserId, { maxSpeed: 80 })).rejects.toThrow('banco');
        });
    });
});
