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
            expect(query).toHaveBeenCalledWith(expect.stringContaining('v.user_id = $1'), [mockUserId]);
        });

        it('returns zero when there are no alerts', async () => {
            mockTotals([]);

            const result = await analyticsService.getSecurityMetrics(mockUserId);

            expect(result.speedingViolations.value).toBe(0);
            expect(result.riskScore.value).toBe(100);
        });
    });
});
